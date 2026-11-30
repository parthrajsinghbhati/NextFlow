const {test}=require('node:test');const assert=require('node:assert/strict');
const {mergeRunSummary,acceptRunDetails}=require('../lib/runHistory.ts');
const summary={id:'run',status:'failed',updatedAt:'2026-11-30T17:00:00.000Z',executions:[{id:'text',status:'completed'},{id:'image',status:'failed'}]};
const detail={...summary,snapshotNodes:[],snapshotEdges:[],executions:[{id:'text',status:'completed',outputData:{output:'what is llm'}},{id:'image',status:'failed',error:'Image provider balance is exhausted'}]};
test('history refresh preserves expanded outputs and errors when the run has not changed',()=>{
 const merged=mergeRunSummary(summary,detail);
 assert.equal(merged.detailsLoaded,true);assert.equal(merged.executions[0].outputData.output,'what is llm');assert.match(merged.executions[1].error,/balance/);
});
test('changed execution summaries require fresh details instead of showing old outputs',()=>{
 const merged=mergeRunSummary({...summary,status:'running',updatedAt:'2026-11-30T17:01:00.000Z'},detail);
 assert.equal(merged.detailsLoaded,false);assert.equal(merged.executions[0].outputData,undefined);
});
test('late active responses and old summaries cannot replace newer terminal results',()=>{
 const active={...summary,status:'running',updatedAt:'2026-11-30T16:59:00.000Z'};
 assert.equal(acceptRunDetails(active,detail),false);
 const merged=mergeRunSummary(active,detail);assert.equal(merged.status,'failed');assert.equal(merged.detailsLoaded,true);assert.equal(merged.executions[0].outputData.output,'what is llm');
 assert.equal(acceptRunDetails({...active,updatedAt:detail.updatedAt},detail),false);
});
