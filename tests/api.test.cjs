const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const graph=require('../lib/workflow/graph.ts'),http=require('../lib/http.ts');
function loadRoute(file,{userId='clerk',prisma={},rateLimit=async()=>{}}={}) {
 const exports={};
 const dependencies={
  '@clerk/nextjs/server':{auth:async()=>({userId})},'@prisma/client':require('@prisma/client'),
  '@/lib/prisma':{prisma},'@/lib/http':http,'@/lib/workflow/graph':graph,
  '@/lib/db':{rateLimit,serializable:fn=>fn(prisma)},'@/lib/media':{assertOwnedMedia:async()=>{}},zod:require('zod'),
 };
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>{if(!(name in dependencies))throw Error(name);return dependencies[name];},Response,Request,console});
 return exports;
}
const body=()=>({workflowId:crypto.randomUUID(),scope:'full',nodeIds:['a'],idempotencyKey:crypto.randomUUID(),nodes:[{id:'a',type:'text',position:{x:0,y:0},data:{text:'x'}}],edges:[]});
const request=data=>new Request('http://local/api/run',{method:'POST',body:JSON.stringify(data)});
test('run endpoint authenticates before touching the database',async()=>{
 const route=loadRoute('app/api/run/route.ts',{userId:null});assert.equal((await route.POST(request(body()))).status,401);
});
test('run endpoint rejects invalid graphs before creating a job',async()=>{
 const route=loadRoute('app/api/run/route.ts');assert.equal((await route.POST(request({...body(),nodeIds:['missing']}))).status,400);
});
test('unowned workflow IDs return 404 and never fall back',async()=>{
 const route=loadRoute('app/api/run/route.ts',{prisma:{workflow:{findFirst:async query=>{assert.equal(query.where.user.clerkId,'clerk');return null;}}}});
 assert.equal((await route.POST(request(body()))).status,404);
});
test('an idempotent retry returns the existing job without consuming a second quota',async()=>{
 const route=loadRoute('app/api/run/route.ts',{prisma:{workflow:{findFirst:async()=>({id:'owned',userId:'u'})},workflowRun:{findUnique:async()=>({id:'existing',status:'pending'})}},rateLimit:async()=>{throw Error('must not run');}});
 const response=await route.POST(request(body()));assert.equal(response.status,202);assert.equal((await response.json()).runId,'existing');
});
test('stale saves use an owner-scoped compare-and-swap and return 409',async()=>{
 const db={workflow:{findFirst:async()=>({userId:'u'}),updateMany:async query=>{assert.deepEqual(JSON.parse(JSON.stringify(query.where)),{id:'workflow',userId:'u',revision:4});return {count:0};}}};db.$transaction=fn=>fn(db);
 const route=loadRoute('app/api/workflows/[id]/route.ts',{prisma:db});
 const response=await route.PUT(request({name:'New',revision:4}),{params:Promise.resolve({id:'workflow'})});assert.equal(response.status,409);
});
test('repeated cancellation never deletes terminal run history',async()=>{
 let deletes=0;
 const db={workflowRun:{findFirst:async()=>({status:'cancelled'}),updateMany:async()=>({count:0}),deleteMany:async()=>{deletes++;}}};db.$transaction=fn=>fn(db);
 const route=loadRoute('app/api/runs/[id]/route.ts',{prisma:db});
 const response=await route.PATCH(request({}),{params:Promise.resolve({id:'run'})});
 assert.equal(response.status,204);assert.equal(deletes,0);
});
