import { auth } from '@clerk/nextjs/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, HttpError, readJson } from '@/lib/http';
import { rateLimit, serializable } from '@/lib/db';
import { assertOwnedMedia } from '@/lib/media';
import { lockActiveUser } from '@/lib/accounts';
import { syncAssetReferences } from '@/lib/assetReferences';
import { runSchema } from '@/lib/workflow/graph';
import { scheduleRun } from '@/lib/workflow/dispatch';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: Request) {
  const { userId } = await auth();
  if(!userId) return new Response('Unauthorized',{status:401});
  try {
    const body = runSchema.parse(await readJson(req));
    const workflow = await prisma.workflow.findFirst({where:{id:body.workflowId,user:{clerkId:userId,deletedAt:null}},select:{id:true,userId:true}});
    if(!workflow) throw new HttpError(404,'Workflow not found');
    const existing = await prisma.workflowRun.findUnique({where:{workflowId_idempotencyKey:{workflowId:workflow.id,idempotencyKey:body.idempotencyKey}}});
    if(existing) {
      if(['pending','running'].includes(existing.status)) scheduleRun(existing.id);
      return Response.json({runId:existing.id,status:existing.status},{status:202});
    }
    await rateLimit(userId,'runs',20,3600);
    await assertOwnedMedia(workflow.userId,body);
    const run = await serializable(async tx=>{
      await lockActiveUser(tx,workflow.userId);
      const duplicate = await tx.workflowRun.findUnique({where:{workflowId_idempotencyKey:{workflowId:workflow.id,idempotencyKey:body.idempotencyKey}}});
      if(duplicate) return duplicate;
      if(await tx.workflowRun.count({where:{workflowId:workflow.id,status:{in:['pending','running']}}})) throw new HttpError(409,'This workflow already has an active run. Reopen it to reconnect.');
      const active = await tx.workflowRun.count({where:{workflow:{userId:workflow.userId},status:{in:['pending','running']}}});
      if(active>=2) throw new HttpError(429,'At most two workflows may be queued or running');
      const count = await tx.workflowRun.count({where:{workflowId:workflow.id}});
      if(count>=500) throw new HttpError(429,'Workflow run history limit reached. Delete old runs before starting another.');
      const created=await tx.workflowRun.create({data:{id:body.idempotencyKey,workflowId:workflow.id,idempotencyKey:body.idempotencyKey,status:'pending',scope:body.scope,nodeIds:body.scope==='full'?body.nodes.map(n=>n.id):body.nodeIds,snapshotNodes:body.nodes as Prisma.InputJsonValue,snapshotEdges:body.edges as Prisma.InputJsonValue}});
      await syncAssetReferences(tx,workflow.userId,body,{runId:created.id},{newParent:true});
      return created;
    });
    scheduleRun(run.id);
    return Response.json({runId:run.id,status:run.status},{status:202});
  } catch(error) {
    if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002') {
      // Concurrent idempotency requests are safe to retry with the same key.
      return Response.json({error:'Request already submitted; retry with the same idempotency key'},{status:409});
    }
    return apiError(error);
  }
}
