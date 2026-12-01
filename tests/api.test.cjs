const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const graph=require('../lib/workflow/graph.ts'),http=require('../lib/http.ts');
function loadRoute(file,{userId='clerk',prisma={},rateLimit=async()=>{},media={},scheduleRun=()=>{},maintainAssets=async()=>({}),env=process.env,serializable=fn=>fn(prisma),verifyWebhook=async()=>{},eraseAccount=async()=>{}}={}) {
 const exports={};
 const dependencies={
  '@clerk/nextjs/server':{auth:async()=>({userId})},'@prisma/client':require('@prisma/client'),
  '@/lib/prisma':{prisma},'@/lib/http':http,'@/lib/workflow/graph':graph,
  '@/lib/accounts':{lockActiveUser:async()=>{},eraseAccount},'@/lib/assetReferences':{privateMediaResponse:async value=>value,syncAssetReferences:async()=>{},retainRemovedReferences:async()=>{}},
  '@clerk/nextjs/webhooks':{verifyWebhook},
  '@/lib/workflow/dispatch':{scheduleRun},'@/lib/maintenance':{maintainAssets},'node:crypto':require('node:crypto'),'node:timers/promises':require('node:timers/promises'),
  '@/lib/db':{rateLimit,serializable},'@/lib/media':{assertOwnedMedia:async()=>{},...media},zod:require('zod'),
 };
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>{if(!(name in dependencies))throw Error(name);return dependencies[name];},Response,Request,Headers,URL,TransformStream,Buffer,process:{env},console});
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
 const scheduled=[];
 const route=loadRoute('app/api/run/route.ts',{prisma:{workflow:{findFirst:async()=>({id:'owned',userId:'u'})},workflowRun:{findUnique:async()=>({id:'existing',status:'pending'})}},rateLimit:async()=>{throw Error('must not run');},scheduleRun:id=>scheduled.push(id)});
 const response=await route.POST(request(body()));assert.equal(response.status,202);assert.equal((await response.json()).runId,'existing');
 assert.deepEqual(scheduled,['existing']);assert.equal(route.maxDuration,300);
});
test('a completed idempotent request never schedules provider execution again',async()=>{
 const route=loadRoute('app/api/run/route.ts',{prisma:{workflow:{findFirst:async()=>({id:'owned',userId:'u'})},workflowRun:{findUnique:async()=>({id:'existing',status:'completed'})}},scheduleRun:()=>{throw Error('must not dispatch');}});
 assert.equal((await route.POST(request(body()))).status,202);
});
test('a new run is dispatched only after its snapshot transaction commits',async()=>{
 let committed=false,scheduled=false;
 const db={workflow:{findFirst:async()=>({id:'owned',userId:'u'})},workflowRun:{findUnique:async()=>null,count:async()=>0,create:async query=>{assert.equal(query.data.id,query.data.idempotencyKey);return {id:'new',status:'pending'};}}};
 const serializable=async fn=>{const result=await fn(db);committed=true;return result;};
 const route=loadRoute('app/api/run/route.ts',{prisma:db,serializable,scheduleRun:id=>{assert.equal(id,'new');assert.ok(committed);scheduled=true;}});
 assert.equal((await route.POST(request(body()))).status,202);assert.ok(scheduled);
});
test('a rolled-back admission never dispatches a provider call',async()=>{
 const db={workflow:{findFirst:async()=>({id:'owned',userId:'u'})},workflowRun:{findUnique:async()=>null,count:async()=>0,create:async()=>({id:'new',status:'pending'})}};
 const route=loadRoute('app/api/run/route.ts',{prisma:db,serializable:async fn=>{await fn(db);throw new http.HttpError(409,'Commit rejected');},scheduleRun:()=>{throw Error('must not dispatch');}});
 assert.equal((await route.POST(request(body()))).status,409);
});
test('Clerk account erasure requires a verified deletion event',async()=>{
 const erased=[];const eraseAccount=async id=>erased.push(id),env={CLERK_WEBHOOK_SIGNING_SECRET:'test-only'};
 const req=new Request('http://local/api/webhooks/clerk',{method:'POST',body:'{}'});
 assert.equal((await loadRoute('app/api/webhooks/clerk/route.ts',{env:{},eraseAccount}).POST(req)).status,503);
 assert.equal((await loadRoute('app/api/webhooks/clerk/route.ts',{env,eraseAccount,verifyWebhook:async()=>{throw Error('signature');}}).POST(req)).status,400);
 assert.deepEqual(erased,[]);
 const route=loadRoute('app/api/webhooks/clerk/route.ts',{env,eraseAccount,verifyWebhook:async()=>({type:'user.deleted',data:{id:'clerk-deleted'}})});
 assert.equal((await route.POST(req)).status,204);assert.deepEqual(erased,['clerk-deleted']);
});
test('maintenance rejects missing configuration and invalid callers before doing work',async()=>{
 let called=0;const maintainAssets=async()=>{called++;return {deleted:1,converted:0};};
 const req=new Request('http://local/api/maintenance');
 assert.equal((await loadRoute('app/api/maintenance/route.ts',{env:{},maintainAssets}).GET(req)).status,503);
 const route=loadRoute('app/api/maintenance/route.ts',{env:{CRON_SECRET:'test-only-secret'},maintainAssets});
 assert.equal((await route.GET(req)).status,401);assert.equal(called,0);
 const res=await route.GET(new Request(req,{headers:{authorization:'Bearer test-only-secret'}}));
 assert.equal(res.status,200);assert.equal(called,1);
});
test('deleting an unowned workflow or run never touches media retention',async()=>{
 for(const [file,model] of [['app/api/workflows/[id]/route.ts','workflow'],['app/api/runs/[id]/route.ts','workflowRun']]){
  const db={[model]:{findFirst:async()=>null}};db.$transaction=fn=>fn(db);
  const route=loadRoute(file,{prisma:db});
  assert.equal((await route.DELETE(new Request('http://local'),{params:Promise.resolve({id:'other'})})).status,404);
 }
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
test('private media rejects an anonymous visitor before accessing storage',async()=>{
 const route=loadRoute('app/api/assets/[id]/route.ts',{userId:null});
 assert.equal((await route.GET(new Request('http://local/api/assets/a'),{params:Promise.resolve({id:'a'})})).status,401);
});
test('private media scopes lookup to an active owner and never redirects to cloud credentials',async()=>{
 const db={asset:{findFirst:async query=>{assert.equal(query.where.user.clerkId,'clerk');assert.equal(query.where.user.deletedAt,null);return {id:'a',status:'ready',deliveryType:'authenticated',format:'jpg',kind:'image',bytes:3};}}};
 const route=loadRoute('app/api/assets/[id]/route.ts',{prisma:db,media:{fetchPrivateAsset:async()=>new Response('jpg',{headers:{'Content-Type':'image/jpeg'}})}});
 const response=await route.GET(new Request('http://local/api/assets/a'),{params:Promise.resolve({id:'a'})});
 assert.equal(response.status,200);assert.equal(response.headers.get('location'),null);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(await response.text(),'jpg');
});
test('private media returns 404 for another owners asset',async()=>{
 const route=loadRoute('app/api/assets/[id]/route.ts',{prisma:{asset:{findFirst:async()=>null}}});
 assert.equal((await route.GET(new Request('http://local/api/assets/a'),{params:Promise.resolve({id:'a'})})).status,404);
});

test('progress polling enforces ownership before reading events or dispatching work',async()=>{
 const route=loadRoute('app/api/runs/[id]/events/route.ts',{prisma:{workflowRun:{findFirst:async query=>{assert.equal(query.where.workflow.user.clerkId,'clerk');return null;}}},scheduleRun:()=>{throw Error('must not dispatch');}});
 assert.equal((await route.GET(new Request('http://local/events?poll=1'),{params:Promise.resolve({id:'other'})})).status,404);
});
test('progress polling returns persisted events after the cursor without redispatching a healthy run',async()=>{
 const route=loadRoute('app/api/runs/[id]/events/route.ts',{prisma:{workflowRun:{findFirst:async()=>({status:'running',leaseExpiresAt:new Date(Date.now()+60000)})},runEvent:{findMany:async query=>{assert.equal(query.where.id.gt,42);assert.equal(query.take,100);return [{id:43,event:'node_done',payload:{runId:'owned',output:'result'}}];}}},scheduleRun:()=>{throw Error('healthy run must not redispatch');}});
 const res=await route.GET(new Request('http://local/events?poll=1&after=42'),{params:Promise.resolve({id:'owned'})});
 assert.equal(res.status,200);assert.match(res.headers.get('cache-control'),/no-store/);assert.deepEqual(await res.json(),{events:[{id:43,event:'node_done',data:{runId:'owned',output:'result'}}],more:false});
});
test('legacy terminal progress is explicit and empty active progress stays active',async()=>{
 for(const status of ['completed','running']){
 const route=loadRoute('app/api/runs/[id]/events/route.ts',{prisma:{workflowRun:{findFirst:async()=>({status,leaseExpiresAt:new Date(Date.now()+60000)}),findUnique:async()=>({status,error:null})},runEvent:{findMany:async()=>[]}}});
 const res=await route.GET(new Request('http://local/events?poll=1'),{params:Promise.resolve({id:'owned'})});const data=await res.json();
 assert.equal(data.events.length,status==='completed'?1:0);if(status==='completed')assert.equal(data.events[0].event,'complete');
 }
});

test('expired database transactions return a retryable message without exposing SQL',async()=>{
 const {Prisma}=require('@prisma/client');
 const error=new Prisma.PrismaClientKnownRequestError('private SQL and credentials',{code:'P2028',clientVersion:'5.22.0'});
 const response=http.apiError(error);assert.equal(response.status,503);assert.equal(response.headers.get('retry-after'),'3');
 const body=await response.text();assert.match(body,/Wait a moment/);assert.equal(body.includes('private SQL'),false);
});
