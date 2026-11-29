const {test}=require('node:test');const assert=require('node:assert/strict');
const {executeGraph}=require('../lib/workflow/engine.ts');
const node=(id,type='llm',data={})=>({id,type,data,position:{x:0,y:0}});
const graph={nodes:[node('a','text',{text:'new'}),node('b','llm',{user_message:'stale'}),node('c','llm',{user_message:'stale-child'}),node('d','text',{text:'independent'})],edges:[{id:'1',source:'a',target:'b',targetHandle:'user_message'},{id:'2',source:'b',target:'c',targetHandle:'user_message'}]};
test('failed parent blocks descendants while independent branches finish',async()=>{
 const called=[],records=[];
 const result=await executeGraph(graph,['b','c','d'],{execute:async(n,inputs)=>{called.push(n.id);if(n.id==='b'){assert.equal(inputs.user_message,'new');throw Error('provider failed');}return String(inputs.text);},record:async(n,status)=>records.push([n.id,status])},new AbortController().signal);
 assert.deepEqual(called.sort(),['a','b','d']);assert.equal(result.status,'failed');assert.equal(result.results.get('c').status,'blocked');assert.ok(records.some(([id,s])=>id==='c'&&s==='blocked'));
});
test('single-node runs execute ancestors and never reuse stale output',async()=>{
 const called=[];
 await executeGraph(graph,['b'],{execute:async(n,inputs)=>{called.push(n.id);return n.id==='a'?'fresh':String(inputs.user_message);},record:async()=>{}},new AbortController().signal);
 assert.deepEqual(called,['a','b']);
});
test('cancellation prevents dependent provider work',async()=>{
 const controller=new AbortController(),called=[];
 await assert.rejects(()=>executeGraph(graph,['c'],{execute:async n=>{called.push(n.id);controller.abort();return 'x';},record:async()=>{}},controller.signal));
 assert.deepEqual(called,['a']);
});
