const {test}=require('node:test');
const assert=require('node:assert/strict');
// Refuse to use DATABASE_URL implicitly: this test creates and deletes fixtures.
const url=process.env.NEXTFLOW_TEST_DATABASE_URL;
if(!url || new URL(url).pathname!=='/nextflow_test')throw new Error('Set NEXTFLOW_TEST_DATABASE_URL to a disposable database named nextflow_test');
process.env.DATABASE_URL=url;
const {prisma}=require('../../lib/prisma.ts');
const {claimRun,processRun,recoverExpiredRuns}=require('../../lib/workflow/jobs.ts');
const {serializable}=require('../../lib/db.ts');

test('PostgreSQL workers claim distinct jobs, persist outputs and fence expired leases',async()=>{
 const user=await prisma.user.create({data:{clerkId:`test-${crypto.randomUUID()}`}});
 try{
  const workflow=await prisma.workflow.create({data:{name:'Worker integration',userId:user.id}});
  const createJob=()=>prisma.workflowRun.create({data:{workflowId:workflow.id,snapshotNodes:[{id:'text',type:'text',position:{x:0,y:0},data:{text:'hello'}}],snapshotEdges:[],nodeIds:['text']}});
  const jobs=await Promise.all([createJob(),createJob()]);
  const claims=await Promise.all([claimRun(),claimRun()]);
  assert.deepEqual(claims.map(c=>c.id).sort(),jobs.map(j=>j.id).sort());
  assert.equal(await claimRun(),null);
  await Promise.all(claims.map(c=>processRun(c.id,c.owner)));
  for(const job of jobs){
   const completed=await prisma.workflowRun.findUniqueOrThrow({where:{id:job.id},include:{executions:true,events:{orderBy:{id:'asc'}}}});
   assert.equal(completed.status,'completed');assert.equal(completed.executions[0].outputData.output,'hello');
   assert.deepEqual(completed.events.map(e=>e.event),['run_start','node_start','node_done','complete']);
  }
  const stale=await createJob();
  await prisma.workflowRun.update({where:{id:stale.id},data:{status:'running',leaseOwner:'dead-worker',leaseExpiresAt:new Date(Date.now()-1000)}});
  await prisma.nodeExecution.create({data:{runId:stale.id,nodeId:'text',nodeType:'text',status:'running'}});
  await recoverExpiredRuns();
  const recovered=await prisma.workflowRun.findUniqueOrThrow({where:{id:stale.id},include:{executions:true}});
  assert.equal(recovered.status,'failed');assert.equal(recovered.executions[0].status,'failed');
  await processRun(stale.id,'dead-worker');
  assert.equal((await prisma.workflowRun.findUniqueOrThrow({where:{id:stale.id}})).status,'failed');
 }finally{
  await prisma.workflow.deleteMany({where:{userId:user.id}});await prisma.user.delete({where:{id:user.id}});await prisma.$disconnect();
 }
});

test('serializable admission transactions retry conflicting concurrent requests',async()=>{
 const user=await prisma.user.create({data:{clerkId:`test-${crypto.randomUUID()}`}});
 try{
  const admit=()=>serializable(async tx=>{
   const count=await tx.workflow.count({where:{userId:user.id}});
   if(count>=1)return false;
   await new Promise(resolve=>setTimeout(resolve,20));
   await tx.workflow.create({data:{userId:user.id,name:'Only one'}});return true;
  });
  const admitted=await Promise.all([admit(),admit()]);
  assert.equal(admitted.filter(Boolean).length,1);assert.equal(await prisma.workflow.count({where:{userId:user.id}}),1);
 }finally{await prisma.workflow.deleteMany({where:{userId:user.id}});await prisma.user.delete({where:{id:user.id}});await prisma.$disconnect();}
});
