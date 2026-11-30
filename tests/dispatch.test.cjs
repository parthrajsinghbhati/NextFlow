const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');

test('post-response dispatch survives client disconnect and duplicate dispatches claim only once',async()=>{
 const callbacks=[],processed=[],recovered=[];let pending=true;
 const jobs={recoverExpiredRuns:async id=>recovered.push(id),claimRun:async id=>{
  if(!pending)return null;pending=false;return {id,owner:'lease'};
 },processRun:async(...args)=>processed.push(args)};
 const exports={};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/workflow/dispatch.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{
  exports,require:name=>name==='next/server'?{after:fn=>callbacks.push(fn)}:jobs,console,
 });
 exports.scheduleRun('run');exports.scheduleRun('run');
 assert.equal(processed.length,0,'the response is not blocked by execution');
 await Promise.all(callbacks.map(fn=>fn()));
 assert.deepEqual(recovered,['run','run']);assert.equal(processed.length,1);
 assert.deepEqual(processed[0],['run','lease'],'execution is independent of the browser request signal');
});
