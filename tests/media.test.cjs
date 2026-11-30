const {test}=require('node:test'); const assert=require('node:assert/strict');
const {validateMediaUrl,readBounded,signParameters}=require('../lib/media.ts');
test('rejects local, private-network, credential, port and redirect destinations',()=>{
 for(const url of ['/../../video.mp4','http://127.0.0.1/admin','https://169.254.169.254/','https://res.cloudinary.com.evil.test/demo/a','https://user@res.cloudinary.com/demo/a','https://res.cloudinary.com:444/demo/a','https://res.cloudinary.com/other/a','https://res.cloudinary.com/demo/%2e%2e/a']) assert.throws(()=>validateMediaUrl(url,'demo'));
 assert.equal(validateMediaUrl('https://res.cloudinary.com/demo/image/upload/v1/a.jpg','demo').hostname,'res.cloudinary.com');
});
test('bounds downloads without trusting content-length',async()=>{
 await assert.rejects(()=>readBounded(new Response('x'.repeat(100)),20),/too large/);
});
test('upload signature covers sorted parameters',()=>{
 assert.equal(signParameters({timestamp:'1',public_id:'a'},'s'),signParameters({public_id:'a',timestamp:'1'},'s'));
 assert.notEqual(signParameters({timestamp:'1',public_id:'a'},'s'),signParameters({timestamp:'1',public_id:'b'},'s'));
});
test('private download URLs are short lived and sign the authenticated delivery type',()=>{
 const {privateDownloadUrl}=require('../lib/media.ts');
 const keys=['CLOUDINARY_CLOUD_NAME','CLOUDINARY_API_KEY','CLOUDINARY_API_SECRET'];const before=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 process.env.CLOUDINARY_CLOUD_NAME='demo';process.env.CLOUDINARY_API_KEY='test-key';process.env.CLOUDINARY_API_SECRET='test-secret';
 try{
  const url=new URL(privateDownloadUrl({publicId:'nextflow/user/asset',kind:'image',format:'jpg',deliveryType:'authenticated'}));
  assert.equal(url.hostname,'api.cloudinary.com');assert.equal(url.searchParams.get('type'),'authenticated');
  assert.ok(Number(url.searchParams.get('expires_at'))-Date.now()/1000<=60);assert.ok(url.searchParams.get('signature'));
  assert.throws(()=>privateDownloadUrl({publicId:'x',kind:'image',format:'jpg',deliveryType:'upload'}),/Invalid private/);
 }finally{for(const key of keys){if(before[key]===undefined)delete process.env[key];else process.env[key]=before[key];}}
});
