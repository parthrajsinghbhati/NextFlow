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
test('a node failure preserves successful upstream results and records its real error on the run',async()=>{
 const user=await prisma.user.create({data:{clerkId:`test-${crypto.randomUUID()}`}});
 try{
  const workflow=await prisma.workflow.create({data:{userId:user.id,name:'Failure reporting'}});
  const job=await prisma.workflowRun.create({data:{workflowId:workflow.id,snapshotNodes:[{id:'text',type:'text',position:{x:0,y:0},data:{text:'hello'}},{id:'llm',type:'llm',position:{x:400,y:0},data:{}}],snapshotEdges:[{id:'edge',source:'text',target:'llm',sourceHandle:'output',targetHandle:'system_prompt'}],nodeIds:['text','llm']}});
  const claim=await claimRun(job.id);assert.equal(claim.id,job.id);await processRun(claim.id,claim.owner);
  const result=await prisma.workflowRun.findUniqueOrThrow({where:{id:job.id},include:{executions:true,events:{orderBy:{id:'asc'}}}});
  assert.equal(result.status,'failed');assert.match(result.error,/Connect a message/);
  assert.equal(result.executions.find(e=>e.nodeId==='text').status,'completed');assert.equal(result.executions.find(e=>e.nodeId==='text').outputData.output,'hello');
  assert.equal(result.events.at(-1).payload.error,result.error);
 }finally{await prisma.workflow.deleteMany({where:{userId:user.id}});await prisma.user.delete({where:{id:user.id}});await prisma.$disconnect();}
});

test('asset references fence collection and deleted accounts cannot be provisioned again',async()=>{
 const {lockActiveUser,eraseAccount}=require('../../lib/accounts.ts');
 const {syncAssetReferences,privateAssetUrl}=require('../../lib/assetReferences.ts');
 const {claimAssetDeletion}=require('../../lib/assetMaintenance.ts');
 const {provisionUser}=require('../../lib/db.ts');
 const clerkId=`test-${crypto.randomUUID()}`,user=await prisma.user.create({data:{clerkId,email:`${crypto.randomUUID()}@example.com`}});
 try{
  const workflow=await prisma.workflow.create({data:{userId:user.id,name:'Asset references'}});
  const id=crypto.randomUUID(),asset=await prisma.asset.create({data:{id,userId:user.id,publicId:`nextflow/${user.id}/${id}`,url:privateAssetUrl(id),kind:'image',status:'ready',format:'jpg',uploadExpiresAt:new Date(0),retainUntil:new Date(0)}});
  const graph={nodes:[{id:'image',type:'uploadImage',position:{x:0,y:0},data:{image_url:asset.url}}],edges:[]};
  await prisma.$transaction(async tx=>{await lockActiveUser(tx,user.id);await syncAssetReferences(tx,user.id,graph,{workflowId:workflow.id},{newParent:true});});
  await prisma.asset.update({where:{id},data:{retainUntil:new Date(0)}});
  assert.equal(await claimAssetDeletion(),null,'a referenced asset must never be collected');
  await prisma.assetReference.deleteMany({where:{assetId:id}});
  const claimed=await claimAssetDeletion();assert.equal(claimed.id,id);
  await assert.rejects(()=>prisma.$transaction(async tx=>{await lockActiveUser(tx,user.id);await syncAssetReferences(tx,user.id,graph,{workflowId:workflow.id});}),/Upload media/);
  assert.equal(await prisma.assetReference.count({where:{assetId:id}}),0);
  const pendingId=crypto.randomUUID();
  await prisma.asset.create({data:{id:pendingId,userId:user.id,publicId:`nextflow/${user.id}/${pendingId}`,url:privateAssetUrl(pendingId),kind:'image',status:'pending',uploadExpiresAt:new Date(Date.now()+3600000),retainUntil:new Date(0)}});
  await eraseAccount(clerkId);await eraseAccount(clerkId);
  assert.equal(await prisma.workflow.count({where:{userId:user.id}}),0);
  const deleted=await prisma.user.findUniqueOrThrow({where:{id:user.id}});assert.ok(deleted.deletedAt);assert.equal(deleted.email,null);
  await assert.rejects(()=>provisionUser(clerkId),e=>e.status===403);
  assert.equal(await claimAssetDeletion(),null,'an upload signature must expire before cleanup forgets its public ID');
  await prisma.asset.update({where:{id:pendingId},data:{uploadExpiresAt:new Date(0)}});
  assert.equal((await claimAssetDeletion()).id,pendingId);
 }finally{
  await prisma.workflow.deleteMany({where:{userId:user.id}});await prisma.asset.deleteMany({where:{userId:user.id}});await prisma.user.delete({where:{id:user.id}});await prisma.$disconnect();
 }
});

test('concurrent graph saves and collection cannot leave a reference to a deleting asset',async()=>{
 const {lockActiveUser}=require('../../lib/accounts.ts');
 const {syncAssetReferences,privateAssetUrl}=require('../../lib/assetReferences.ts');
 const {claimAssetDeletion}=require('../../lib/assetMaintenance.ts');
 const user=await prisma.user.create({data:{clerkId:`test-${crypto.randomUUID()}`}});
 try{
  const workflow=await prisma.workflow.create({data:{userId:user.id,name:'Collection race'}});
  for(let i=0;i<5;i++){
   const id=crypto.randomUUID();await prisma.asset.create({data:{id,userId:user.id,publicId:`nextflow/${user.id}/${id}`,url:privateAssetUrl(id),kind:'image',status:'ready',format:'jpg',uploadExpiresAt:new Date(0),retainUntil:new Date(0)}});
   const graph={nodes:[{id:'image',type:'uploadImage',position:{x:0,y:0},data:{image_url:privateAssetUrl(id)}}],edges:[]};
   await Promise.allSettled([prisma.$transaction(async tx=>{await lockActiveUser(tx,user.id);await syncAssetReferences(tx,user.id,graph,{workflowId:workflow.id});}),claimAssetDeletion()]);
   const asset=await prisma.asset.findUniqueOrThrow({where:{id},include:{_count:{select:{references:true}}}});
   assert.ok(asset.status==='ready'||asset._count.references===0);
   await prisma.asset.delete({where:{id}});
  }
 }finally{await prisma.workflow.deleteMany({where:{userId:user.id}});await prisma.asset.deleteMany({where:{userId:user.id}});await prisma.user.delete({where:{id:user.id}});await prisma.$disconnect();}
});

test('remote transaction latency above five seconds does not expire admission prematurely',async()=>{
 // The former Prisma default expired this transaction after five seconds.
 try {
  const value=await serializable(async tx=>{
   await tx.$queryRaw`SELECT 1 AS value FROM pg_sleep(6)`;
   const rows=await tx.$queryRaw`SELECT 1 AS value`;return rows[0].value;
  });
  assert.equal(value,1);
 } finally {await prisma.$disconnect();}
});
