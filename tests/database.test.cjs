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
  const original=prisma.$queryRaw;
  prisma.$queryRaw=async(strings,...values)=>(await db.query(strings.reduce((sql,part,i)=>sql+(i?'$'+i:'')+part,''),values.map(value=>value instanceof Date?value.toISOString():value))).rows;
  try {
    const claim=await claimRun();assert.equal(claim.id,'job');assert.ok(claim.owner);
    assert.equal(await claimRun(),null);
    const row=(await db.query('SELECT status,"leaseOwner","leaseExpiresAt" FROM "WorkflowRun" WHERE id=$1',['job'])).rows[0];
    assert.equal(row.status,'running');assert.equal(row.leaseOwner,claim.owner);assert.ok(new Date(row.leaseExpiresAt)>new Date());
  } finally {prisma.$queryRaw=original;}
  await db.query(`DELETE FROM "Workflow" WHERE id='w'`);
  assert.equal((await db.query('SELECT count(*) FROM "NodeExecution"')).rows[0].count,0);
 }finally{await db.close();}
});
