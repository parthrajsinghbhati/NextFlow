const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');

test('failed cloud deletion retains its database record; a retry removes it only after every namespace acknowledges',async()=>{
 let fail=true,deleted=0;const updates=[],namespaces=[];
 const asset={id:'asset',publicId:'nextflow/u/asset',cleanupOwner:'lease',cleanupAttempts:1};
 const prisma={
  $queryRaw:async()=>[asset],
  asset:{deleteMany:async query=>{assert.equal(query.where.cleanupOwner,'lease');deleted++;},updateMany:async query=>updates.push(query)},
 };
 const cloudAction=async(kind,action,values)=>{
  if(fail)throw Error('Network timeout after provider received the request');
  namespaces.push(`${kind}/${values.type}`);return {result:'not found'};
 };
 const exports={};
 const dependencies={'node:crypto':require('node:crypto'),'./prisma':{prisma},'./media':{cloudAction}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/assetMaintenance.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>dependencies[name],Date});
 assert.equal(await exports.cleanupOneAsset(),false);assert.equal(deleted,0);
 assert.equal(updates.length,1);assert.ok(updates[0].data.cleanupAfter>new Date());
 fail=false;
 assert.equal(await exports.cleanupOneAsset(),true);assert.equal(deleted,1);
 assert.deepEqual(namespaces.sort(),['image/authenticated','image/upload','raw/authenticated','raw/upload','video/authenticated','video/upload']);
});
