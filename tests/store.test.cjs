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
