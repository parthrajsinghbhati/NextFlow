const {test}=require('node:test');const assert=require('node:assert/strict');
const {observeRun,parseEvent}=require('../lib/runClient.ts');
test('reconnects after EOF and resumes after the last acknowledged event',async()=>{
 let calls=0;const events=[];
 const fetcher=async url=>{calls++;if(calls===1)return new Response('id: 12\nevent: node_start\ndata: {"nodeId":"a"}\n\n');assert.match(url,/after=12$/);return new Response('id: 13\nevent: complete\ndata: {"status":"completed"}\n\n');};
 await observeRun('run',event=>events.push(event),new AbortController().signal,fetcher);
 assert.equal(calls,2);assert.deepEqual(events.map(e=>e.event),['node_start','complete']);
});
test('authorization failures do not retry indefinitely',async()=>{
 await assert.rejects(()=>observeRun('run',()=>{},new AbortController().signal,async()=>new Response('Unauthorized',{status:401})),/Unauthorized/);
});
test('supports multiline event data and ignores heartbeats',()=>{
 assert.equal(parseEvent(': heartbeat'),null);assert.deepEqual(parseEvent('event: complete\ndata: {\ndata: "status":"failed"}').data,{status:'failed'});
});
test('cancelling observation releases a stalled stream',async()=>{
 const controller=new AbortController();let cancelled=false;
 const stream=new ReadableStream({cancel(){cancelled=true;}});
 const observation=observeRun('run',()=>{},controller.signal,async()=>new Response(stream));
 setTimeout(()=>controller.abort(),10);await observation;assert.equal(cancelled,true);
});
