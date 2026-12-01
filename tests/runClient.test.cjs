const {test}=require('node:test');const assert=require('node:assert/strict');
const {observeRun,submitRun,cancelRunRequest}=require('../lib/runClient.ts');
test('short progress requests resume from persisted cursor and suppress duplicate events',async()=>{
 let calls=0;const events=[];
 const fetcher=async url=>{calls++;assert.match(url,/poll=1/);if(calls===1)return Response.json({events:[{id:12,event:'node_start',data:{nodeId:'a'}}],more:true});assert.match(url,/after=12$/);return Response.json({events:[{id:12,event:'node_start',data:{nodeId:'a'}},{id:13,event:'complete',data:{status:'completed'}}]});};
 await observeRun('run',event=>events.push(event),new AbortController().signal,fetcher);
 assert.equal(calls,2);assert.deepEqual(events.map(e=>e.event),['node_start','complete']);
});
test('authorization failures do not retry indefinitely',async()=>{
 await assert.rejects(()=>observeRun('run',()=>{},new AbortController().signal,async()=>new Response('Unauthorized',{status:401})),/Unauthorized/);
});
test('an empty progress batch does not complete a running workflow',async()=>{
 const controller=new AbortController();const events=[];let calls=0;
 await observeRun('run',event=>events.push(event),controller.signal,async()=>{calls++;controller.abort();return Response.json({events:[]});});
 assert.equal(calls,1);assert.deepEqual(events,[]);
});
test('cancelling observation aborts an in-flight progress request',async()=>{
 const controller=new AbortController();let cancelled=false;
 const task=observeRun('run',()=>{},controller.signal,async(_url,{signal})=>new Promise((_resolve,reject)=>{signal.addEventListener('abort',()=>{cancelled=true;reject(signal.reason);},{once:true});}));
 controller.abort();await task;assert.equal(cancelled,true);
});

test('accepted runs can be observed even while the POST response is held open',async()=>{
 let posts=0;const key=crypto.randomUUID(),workflowId=crypto.randomUUID();
 const id=await submitRun({workflowId,idempotencyKey:key},async(url)=>{
  if(url==='/api/run'){posts++;return new Promise(()=>{});}
  assert.equal(url,`/api/runs/${key}`);return Response.json({id:key,workflowId});
 });
 assert.equal(id,key);assert.equal(posts,1);
});
test('submission errors surface directly and never create an automatic second run',async()=>{
 let posts=0;
 await assert.rejects(()=>submitRun({workflowId:'workflow',idempotencyKey:'key'},async()=>{posts++;return Response.json({error:'Workflow limit reached'},{status:429});}),/Workflow limit reached/);
 assert.equal(posts,1);
});

test('cancellation waits for admission without resubmitting or running a provider',async()=>{
 let calls=0;
 await cancelRunRequest('known-id',async(url,init)=>{assert.equal(url,'/api/runs/known-id');assert.equal(init.method,'PATCH');calls++;return new Response(null,{status:calls===1?404:204});});
 assert.equal(calls,2);
});
