const {test,beforeEach}=require('node:test');const assert=require('node:assert/strict');
const {useWorkflowStore:store}=require('../store/workflowStore.ts');
const {createSaveQueue}=require('../lib/drafts.ts');
const node=(id,text)=>({id,type:'text',position:{x:0,y:0},data:{text}});
beforeEach(()=>{store.getState().setWorkflowId(crypto.randomUUID());store.getState().setNodesAndEdges([node('same','draft')],[]);});
test('history preview never replaces the graph used by saves',()=>{
 const state=store.getState();state.setPreviewRun({id:'old',workflowId:state.workflowId,snapshotNodes:[node('same','historical')],snapshotEdges:[],executions:[]});
 assert.equal(store.getState().nodes[0].data.text,'draft');assert.equal(store.getState().previewGraph.nodes[0].data.text,'historical');
 state.setPreviewRun(null);assert.equal(store.getState().nodes[0].data.text,'draft');
});
test('connecting normal editor nodes creates a short persistent edge ID',()=>{
 const source='text-'+crypto.randomUUID(),target='llm-'+crypto.randomUUID();
 const s=store.getState();s.setNodesAndEdges([node(source,'message'),{id:target,type:'llm',data:{},position:{x:400,y:0}}],[]);
 s.onConnect({source,target,sourceHandle:'output',targetHandle:'user_message'});
 const edges=store.getState().edges;assert.equal(edges.length,1);assert.ok(edges[0].id.length<=100);
 const {graphSchema}=require('../lib/workflow/graph.ts');
 assert.equal(graphSchema.parse({nodes:store.getState().nodes,edges}).edges.length,1);
});
test('an invalid loaded draft is preserved and execution reports a readable error before contacting APIs',async()=>{
 const s=store.getState(),original=global.fetch;
 s.setNodesAndEdges([node('text','message'),{id:'llm',type:'llm',data:{},position:{x:400,y:0}}],[{id:'legacy',source:'text',target:'llm',targetHandle:'images'}]);
 global.fetch=async()=>{throw Error('Invalid drafts must not reach the API');};
 try{
  await s.runWorkflow('full');
  assert.equal(store.getState().edges[0].id,'legacy');
  assert.match(store.getState().runError,/text output.*images/);
  assert.equal(store.getState().runError.includes('"code"'),false);
  assert.equal(store.getState().isRunning,false);
 }finally{global.fetch=original;}
});
test('restore is explicit and undo recovers the original draft',()=>{
 const state=store.getState();state.setPreviewRun({id:'old',workflowId:state.workflowId,snapshotNodes:[node('same','historical')],snapshotEdges:[],executions:[]});
 state.applyPreview();assert.equal(store.getState().nodes[0].data.text,'historical');state.undo();assert.equal(store.getState().nodes[0].data.text,'draft');
});
test('workflow changes clear preview, selection, undo and execution identity',()=>{
 const s=store.getState();s.setPreviewRun({id:'old',workflowId:s.workflowId,snapshotNodes:[node('same','old')],snapshotEdges:[],executions:[]});s.setSelectedNodes(['same']);s.saveSnapshot();s.setWorkflowId('next');
 const current=store.getState();assert.equal(current.previewGraph,null);assert.deepEqual(current.nodes,[]);assert.deepEqual(current.undoStack,[]);assert.deepEqual(current.selectedNodes,[]);assert.equal(current.activeRunId,null);
});
test('edits, imports and deletes can be undone',()=>{
 const s=store.getState();s.updateNodeData('same',{text:'edited'});s.undo();assert.equal(store.getState().nodes[0].data.text,'draft');
 s.importGraph({nodes:[node('new','imported')],edges:[]});s.undo();assert.equal(store.getState().nodes[0].data.text,'draft');
 s.onNodesChange([{type:'remove',id:'same'}]);s.undo();assert.equal(store.getState().nodes[0].id,'same');
});
test('save queue serializes revisions and survives a failed save',async()=>{
 const queue=createSaveQueue(),order=[];let revision=0;
 const first=queue(async()=>{order.push('first-start');await new Promise(r=>setTimeout(r,10));revision++;order.push('first-end');return false;});
 const second=queue(async()=>{assert.equal(revision,1);order.push('second');return true;});
 assert.equal(await first,false);assert.equal(await second,true);assert.deepEqual(order,['first-start','first-end','second']);
 await assert.rejects(queue(async()=>{throw Error('network');}));assert.equal(await queue(async()=>true),true);
});
test('late submission responses cannot mutate a newly opened workflow',async()=>{
 const originalFetch=global.fetch;let resolve;
 global.fetch=()=>new Promise(r=>{resolve=r;});
 try{
  const task=store.getState().runWorkflow('full');
  store.getState().setWorkflowId(crypto.randomUUID());store.getState().setNodesAndEdges([node('same','new workflow')],[]);
  resolve(Response.json({runId:'old-run'},{status:202}));await task;
  assert.equal(store.getState().nodes[0].data.text,'new workflow');assert.equal(store.getState().isRunning,false);assert.equal(store.getState().activeRunId,null);
 }finally{global.fetch=originalFetch;}
});
test('observing an older graph does not apply its outputs to the current draft',async()=>{
 const originalFetch=global.fetch,workflowId=store.getState().workflowId;
 global.fetch=async url=>url.endsWith('/events?poll=1&after=0')?Response.json({events:[{event:'node_done',data:{runId:'old',nodeId:'same',status:'success',output:'stale result'}},{event:'complete',data:{runId:'old',status:'completed'}}]}):Response.json({workflowId,snapshotNodes:[node('same','old configuration')],snapshotEdges:[]});
 try{await store.getState().resumeRun('old');assert.equal(store.getState().nodes[0].data.output,undefined);assert.equal(store.getState().nodes[0].data.text,'draft');}
 finally{global.fetch=originalFetch;}
});
test('a failed image node leaves the completed text node green and reports the actual provider error',async()=>{
 const originalFetch=global.fetch,workflowId=store.getState().workflowId;
 const text=node('text','what is llm'),image={id:'image',type:'llm',position:{x:400,y:0},data:{model:'pollinations-flux'}};
 const edges=[{id:'edge',source:'text',target:'image',sourceHandle:'output',targetHandle:'user_message'}];
 store.getState().setNodesAndEdges([text,image],edges);
 const error='Image provider balance is exhausted';
 const stream=[['node_done',{nodeId:'text',status:'success',output:'what is llm'}],['node_done',{nodeId:'image',status:'error',error}],['complete',{status:'failed',error:null}]].map(([event,data])=>({event,data:{runId:'run',...data}}));
 global.fetch=async url=>url.endsWith('/events?poll=1&after=0')?Response.json({events:stream}):Response.json({workflowId,snapshotNodes:[{...text,position:{x:100.1234567890123,y:0}},image],snapshotEdges:edges,executions:[]});
 try{
  await store.getState().resumeRun('run');
  const state=store.getState();assert.equal(state.nodes[0].data.executionState,'success');assert.equal(state.nodes[0].data.output,'what is llm');assert.equal(state.nodes[1].data.error,error);
  assert.equal(state.runError,error);assert.equal(state.runNotice,null);assert.equal(state.isRunning,false);
 }finally{global.fetch=originalFetch;}
});
test('reconnecting to a terminal legacy run restores outputs even without node events',async()=>{
 const originalFetch=global.fetch,workflowId=store.getState().workflowId;
 global.fetch=async url=>url.endsWith('/events?poll=1&after=0')?Response.json({events:[{event:'complete',data:{runId:'legacy',status:'completed'}}]}):Response.json({workflowId,snapshotNodes:[node('same','draft')],snapshotEdges:[],executions:[{nodeId:'same',status:'completed',outputData:{output:'draft'}}]});
 try{await store.getState().resumeRun('legacy');assert.equal(store.getState().nodes[0].data.output,'draft');assert.equal(store.getState().nodes[0].data.executionState,'success');}
 finally{global.fetch=originalFetch;}
});

test('cancelling during submission is sent as soon as the run ID arrives',async()=>{
 const originalFetch=global.fetch,workflowId=store.getState().workflowId;let resolveSubmission;const calls=[];
 global.fetch=async(url,init={})=>{
  calls.push([url,init.method]);
  if(url==='/api/run')return new Promise(resolve=>{resolveSubmission=resolve;});
  if(init.method==='PATCH')return new Response(null,{status:204});
  if(url.includes('/events?'))return Response.json({events:[{event:'complete',data:{runId:'queued',status:'cancelled'}}]});
  return Response.json({workflowId,snapshotNodes:[node('same','draft')],snapshotEdges:[],executions:[]});
 };
 try{
  const task=store.getState().runWorkflow('full');await store.getState().cancelRun();
  assert.equal(store.getState().runNotice,'Cancelling run…');
  resolveSubmission(Response.json({runId:'queued'},{status:202}));await task;
  assert.ok(calls.some(([url,method])=>url==='/api/runs/queued'&&method==='PATCH'));
  assert.equal(store.getState().isRunning,false);assert.equal(store.getState().runNotice,'Run cancelled.');assert.equal(store.getState().runError,null);
 }finally{global.fetch=originalFetch;}
});
