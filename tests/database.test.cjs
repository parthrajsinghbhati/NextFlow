const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {prisma}=require('../lib/prisma.ts');
const {claimRun}=require('../lib/workflow/jobs.ts');

test('migrations preserve historical status and duplicate attempts; constraints and claims work',async()=>{
 // Prisma treats timestamp-without-time-zone values as UTC; match that parser.
 const db=new PGlite({parsers:{1114:value=>new Date(value.replace(' ','T')+'Z')}});
 try {
  await db.exec(fs.readFileSync('prisma/migrations/202611290001_baseline/migration.sql','utf8'));
  await db.exec(`INSERT INTO "User" (id,"clerkId",email,"updatedAt") VALUES ('u','clerk','a@example.com',NOW());
    INSERT INTO "Workflow" (id,name,"userId","updatedAt") VALUES ('w','Draft','u',NOW());
    INSERT INTO "WorkflowRun" (id,"workflowId",status,"updatedAt") VALUES ('old','w','completed',NOW());
    INSERT INTO "NodeExecution" (id,"runId","nodeId","nodeType",status) VALUES ('e1','old','n','text','completed'),('e2','old','n','text','failed');`);
  await db.exec(fs.readFileSync('prisma/migrations/202611290002_hardening/migration.sql','utf8'));
  assert.equal((await db.query('SELECT status FROM "WorkflowRun" WHERE id=$1',['old'])).rows[0].status,'completed');
  assert.deepEqual((await db.query('SELECT status,attempt FROM "NodeExecution" ORDER BY id')).rows,[{status:'completed',attempt:1},{status:'failed',attempt:2}]);
  await assert.rejects(()=>db.query(`INSERT INTO "NodeExecution" (id,"runId","nodeId","nodeType",status,attempt) VALUES ('e3','old','n','text','completed',1)`),/unique/i);
  await assert.rejects(()=>db.query(`UPDATE "WorkflowRun" SET status='typo' WHERE id='old'`),/invalid input/i);
  const first=await db.query(`UPDATE "Workflow" SET name='First', revision=revision+1 WHERE id='w' AND "userId"='u' AND revision=0 RETURNING revision`);
  const second=await db.query(`UPDATE "Workflow" SET name='Stale', revision=revision+1 WHERE id='w' AND "userId"='u' AND revision=0 RETURNING revision`);
  assert.equal(first.rows[0].revision,1);assert.equal(second.rows.length,0);
  await db.query(`INSERT INTO "WorkflowRun" (id,"workflowId",status,"updatedAt","idempotencyKey") VALUES ('job','w','pending',NOW(),'key')`);
  await assert.rejects(()=>db.query(`INSERT INTO "WorkflowRun" (id,"workflowId",status,"updatedAt","idempotencyKey") VALUES ('duplicate','w','pending',NOW(),'key')`),/unique/i);
  const legacyUrl='https://res.cloudinary.com/demo/image/upload/legacy.jpg';
  await db.query(`INSERT INTO "Asset" (id,"userId","publicId",url,kind,bytes) VALUES ('legacy','u','legacy',$1,'image',10)`,[legacyUrl]);
  await db.query(`UPDATE "Workflow" SET nodes=$1::jsonb WHERE id='w'`,[JSON.stringify([{data:{image_url:legacyUrl}}])]);
  await db.query(`UPDATE "NodeExecution" SET "outputData"=$1::jsonb WHERE id='e1'`,[JSON.stringify({output:legacyUrl})]);
  await db.exec(fs.readFileSync('prisma/migrations/202611300001_private_media/migration.sql','utf8'));
  const migrated=(await db.query(`SELECT url,"legacyUrl","deliveryType",status FROM "Asset" WHERE id='legacy'`)).rows[0];
  assert.deepEqual(migrated,{url:'/api/assets/legacy',legacyUrl,deliveryType:'upload',status:'ready'});
  assert.equal((await db.query(`SELECT count(*) FROM "AssetReference" WHERE "assetId"='legacy'`)).rows[0].count,2);
  await assert.rejects(()=>db.query(`INSERT INTO "AssetReference" (id,"assetId") VALUES ('invalid','legacy')`),/check constraint/i);
  await db.query(`INSERT INTO "WorkflowRun" (id,"workflowId",status,"updatedAt") VALUES ('target','w','pending',NOW())`);
  const original=prisma.$queryRaw;
  prisma.$queryRaw=async(strings,...values)=>(await db.query(strings.reduce((sql,part,i)=>sql+(i?'$'+i:'')+part,''),values.map(value=>value instanceof Date?value.toISOString():value))).rows;
  try {
    assert.equal(await claimRun('unknown'),null,'a request must not claim someone else\'s pending run');
    const target=await claimRun('target');assert.equal(target.id,'target');
    assert.equal(await claimRun('target'),null,'reconnects cannot execute the same provider call twice');
    const claim=await claimRun();assert.equal(claim.id,'job');assert.ok(claim.owner);
    assert.equal(await claimRun(),null);
    const row=(await db.query('SELECT status,"leaseOwner","leaseExpiresAt" FROM "WorkflowRun" WHERE id=$1',['job'])).rows[0];
    assert.equal(row.status,'running');assert.equal(row.leaseOwner,claim.owner);assert.ok(new Date(row.leaseExpiresAt)>new Date());
  } finally {prisma.$queryRaw=original;}
  await db.query(`DELETE FROM "Workflow" WHERE id='w'`);
  assert.equal((await db.query('SELECT count(*) FROM "NodeExecution"')).rows[0].count,0);
 }finally{await db.close();}
});
