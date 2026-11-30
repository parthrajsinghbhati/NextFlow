import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { executeGraph } from './engine';
import { executeNode } from './executors';
import { graphSchema } from './graph';
import { assertOwnedMedia } from '../media';

export const LEASE_MS = 30_000;
// Leave time for admission, stream rotation and final writes within a 300s function.
export const RUN_TIMEOUT_MS = 4 * 60_000;
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

export async function finishRun(id: string, owner: string | null, status: 'completed'|'failed'|'cancelled', error?: string) {
  return prisma.$transaction(async tx => {
    const claimed = await tx.workflowRun.updateMany({where:{id,status:'running',leaseOwner:owner},data:{status,error,completedAt:new Date(),leaseExpiresAt:null,leaseOwner:null}});
    if(!claimed.count) return;
    await tx.nodeExecution.updateMany({where:{runId:id,status:'running'},data:{status:status==='cancelled'?'cancelled':'failed',error:error || 'Execution interrupted',completedAt:new Date()}});
    await tx.runEvent.create({data:{runId:id,event:'complete',payload:{runId:id,status,error:error || null}}});
  });
}
export async function recoverExpiredRuns(id?: string) {
  const expired = await prisma.workflowRun.findMany({where:{...(id?{id}:{}),status:'running',OR:[{leaseExpiresAt:{lt:new Date()}},{leaseExpiresAt:null}]},select:{id:true,leaseOwner:true},take:100});
  for(const run of expired) {
    // Recheck expiry under a row lock: a concurrent heartbeat can renew the lease.
    await prisma.$transaction(async tx => {
      const changed = await tx.workflowRun.updateMany({where:{id:run.id,status:'running',leaseOwner:run.leaseOwner,OR:[{leaseExpiresAt:{lt:new Date()}},{leaseExpiresAt:null}]},data:{status:'failed',error:'Worker interrupted. Review results before starting a new run.',completedAt:new Date(),leaseExpiresAt:null,leaseOwner:null}});
      if(!changed.count) return;
      await tx.nodeExecution.updateMany({where:{runId:run.id,status:'running'},data:{status:'failed',error:'Worker interrupted',completedAt:new Date()}});
      await tx.runEvent.create({data:{runId:run.id,event:'complete',payload:{runId:run.id,status:'failed',error:'Worker interrupted. Start a new run to retry.'}}});
    });
  }
  await prisma.rateLimit.deleteMany({where:{expiresAt:{lt:new Date()}}});
}
export async function claimRun(id?: string) {
  const owner = randomUUID(), now = new Date(), expiry = new Date(Date.now()+LEASE_MS), deadline = new Date(Date.now()+RUN_TIMEOUT_MS);
  const rows = await prisma.$queryRaw<{id:string}[]>`
    UPDATE "WorkflowRun" SET "status" = 'running', "leaseOwner" = ${owner}, "leaseExpiresAt" = ${expiry}, "deadlineAt" = ${deadline}, "startedAt" = ${now}, "updatedAt" = ${now}
    WHERE "id" = (SELECT "id" FROM "WorkflowRun" WHERE "status" = 'pending' AND "cancelRequested" = false AND (${id ?? null}::text IS NULL OR "id"=${id ?? null}) AND "workflowId" IN (SELECT w."id" FROM "Workflow" w JOIN "User" u ON u."id"=w."userId" WHERE u."deletedAt" IS NULL) ORDER BY "createdAt" ASC FOR UPDATE SKIP LOCKED LIMIT 1)
    RETURNING "id"`;
  return rows[0] ? {id:rows[0].id,owner} : null;
}
export async function processRun(id: string, owner: string, shutdown?: AbortSignal) {
  const control = new AbortController();
  const signal = AbortSignal.any([control.signal,AbortSignal.timeout(RUN_TIMEOUT_MS),...(shutdown?[shutdown]:[])]);
  let heartbeatBusy = false;
  const heartbeat = setInterval(async()=>{
    if(heartbeatBusy) return; heartbeatBusy=true;
    try {
      const count = await prisma.workflowRun.updateMany({where:{id,leaseOwner:owner,status:'running',cancelRequested:false},data:{leaseExpiresAt:new Date(Date.now()+LEASE_MS)}});
      if(!count.count) control.abort(new Error('Run cancelled or lease lost'));
    } catch {control.abort(new Error('Could not renew worker lease'));}
    finally {heartbeatBusy=false;}
  },5_000);
  try {
    const run = await prisma.workflowRun.findUniqueOrThrow({where:{id},include:{workflow:{select:{userId:true}}}});
    if(run.leaseOwner !== owner || run.status !== 'running') return;
    if(run.cancelRequested) throw new Error('Run cancelled');
    const graph = graphSchema.parse({nodes:run.snapshotNodes,edges:run.snapshotEdges});
    await assertOwnedMedia(run.workflow.userId,graph);
    await prisma.runEvent.create({data:{runId:id,event:'run_start',payload:{runId:id}}});
    const result = await executeGraph(graph,run.nodeIds as string[],{
      execute:(node,inputs,signal)=>executeNode(node,inputs,run.workflow.userId,signal,id),
      record:async(node,status,inputs,result)=>{
        signal.throwIfAborted();
        await prisma.$transaction(async tx=>{
          // All writers acquire the run row first. This fences expired/cancelled workers.
          const live = await tx.workflowRun.updateMany({where:{id,leaseOwner:owner,status:'running',cancelRequested:false,leaseExpiresAt:{gt:new Date()}},data:{updatedAt:new Date()}});
          if(!live.count) throw new Error('Worker lease lost');
          const key = {runId_nodeId_attempt:{runId:id,nodeId:node.id,attempt:1}};
          const data = {status,inputData:json(inputs),...(status==='running'?{startedAt:new Date()}:{completedAt:new Date(),outputData:json({output:result?.output ?? null}),error:result?.error})};
          await tx.nodeExecution.upsert({where:key,create:{runId:id,nodeId:node.id,nodeType:node.type,...data},update:data});
          await tx.runEvent.create({data:{runId:id,event:status==='running'?'node_start':'node_done',payload:json({runId:id,nodeId:node.id,nodeType:node.type,status:status==='completed'?'success':status==='failed'||status==='blocked'?'error':status,output:result?.output,error:result?.error})}});
        });
      },
    },signal);
    const latest = await prisma.workflowRun.findUnique({where:{id},select:{cancelRequested:true}});
    const failure=[...result.results.values()].find(node=>node.status==='failed');
    await finishRun(id,owner,latest?.cancelRequested?'cancelled':result.status,latest?.cancelRequested?'Run cancelled':failure?.error);
  } catch(error) {
    const run = await prisma.workflowRun.findUnique({where:{id},select:{cancelRequested:true}});
    await finishRun(id,owner,run?.cancelRequested?'cancelled':'failed',signal.aborted?'Run cancelled, interrupted, or timed out':error instanceof Error?error.message:'Execution failed');
  } finally { clearInterval(heartbeat); }
}
