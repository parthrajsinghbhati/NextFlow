const {test}=require('node:test');const assert=require('node:assert/strict');
const {generateImage}=require('../lib/workflow/imageProvider.ts');
async function withKey(key,fn){const names=['CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN'];const before=names.map(n=>process.env[n]);process.env.CLOUDFLARE_ACCOUNT_ID='a'.repeat(32);if(key===undefined)delete process.env.CLOUDFLARE_API_TOKEN;else process.env.CLOUDFLARE_API_TOKEN=key;try{await fn();}finally{names.forEach((n,i)=>{if(before[i]===undefined)delete process.env[n];else process.env[n]=before[i];});}}
const signal=()=>new AbortController().signal;
test('image generation fails clearly before contacting a provider when a secret key is missing',async()=>{
 for(const key of [undefined,''])await withKey(key,()=>assert.rejects(()=>generateImage('test',512,512,signal(),async()=>{throw Error('must not call');}),/not configured/));
});
test('image generation uses the maintained endpoint with a header secret and bounded response',async()=>{
 await withKey('sk_test-only',async()=>{
  const output=await generateImage('a blue circle',512,768,signal(),async(url,init)=>{
   assert.equal(url.origin,'https://api.cloudflare.com');assert.equal(url.pathname,'/client/v4/accounts/'+ 'a'.repeat(32)+'/ai/run/@cf/black-forest-labs/flux-1-schnell');assert.equal(url.search,'');assert.equal(init.method,'POST');const body=JSON.parse(init.body);assert.equal(body.prompt,'a blue circle');assert.equal(body.steps,4);assert.equal('width' in body,false);assert.equal('seed' in body,false);
   assert.equal(init.headers.Authorization,'Bearer sk_test-only');assert.equal(init.redirect,'error');return Response.json({success:true,result:{image:Buffer.from('image-bytes').toString('base64')}});
  });assert.equal(output.toString(),'image-bytes');
 });
});
test('free service permission, quota, rate and outage errors stay distinct and are never retried automatically',async()=>{
 await withKey('sk_test-only',async()=>{
  for(const [status,message]of [[401,/token/],[403,/permission/],[402,/generation allowance/],[429,/quota or rate limit/],[503,/temporarily unavailable/]]){
   let requests=0;
   await assert.rejects(()=>generateImage('test',512,512,signal(),async()=>{requests++;return new Response('private upstream diagnostics',{status});}),message);
   assert.equal(requests,1);
  }
 });
});
test('provider success with HTML is rejected as an invalid image response',async()=>{
 await withKey('sk_test-only',()=>assert.rejects(()=>generateImage('test',512,512,signal(),async()=>new Response('<html>error</html>',{headers:{'Content-Type':'text/html'}})),/invalid image response/));
});
test('malformed or unsuccessful JSON never becomes an image result',async()=>{
 await withKey('test-only',async()=>{
  for(const body of ['{',JSON.stringify({success:false,result:{image:'aGVsbG8='}}),JSON.stringify({success:true,result:{image:'not-base64'}})]){
   await assert.rejects(()=>generateImage('test',512,512,signal(),async()=>new Response(body,{headers:{'Content-Type':'application/json'}})),/invalid image response/);
  }
 });
});
test('oversized image prompts fail before consuming free allowance',async()=>{
 await withKey('test-only',()=>assert.rejects(()=>generateImage('x'.repeat(2049),512,512,signal(),async()=>{throw Error('must not request');}),/2,048/));
});

test('copied credentials tolerate surrounding whitespace but reject embedded control characters',async()=>{
 await withKey('  test-only\n',()=>generateImage('test',512,512,signal(),async(url,init)=>{
  assert.equal(init.headers.Authorization,'Bearer test-only');return Response.json({success:true,result:{image:'aGVsbG8='}});
 }));
 await withKey('test\nonly',()=>assert.rejects(()=>generateImage('test',512,512,signal(),async()=>{throw Error('must not request');}),/invalid characters/));
});
test('transport failures expose only allowlisted codes, never upstream secrets',async()=>{
 await withKey('test-only',async()=>{
  for(const code of ['ENOTFOUND','SECRET_TOKEN']) {
   await assert.rejects(()=>generateImage('test',512,512,signal(),async()=>{throw new Error('private credential',{cause:{code}});}),error=>{
    assert.match(error.message,/could not connect to Cloudflare/);assert.equal(error.message.includes('private credential'),false);assert.equal(error.message.includes('SECRET_TOKEN'),false);assert.equal(error.message.includes('ENOTFOUND'),code==='ENOTFOUND');return true;
   });
  }
 });
});

test('provider rejection preserves numeric diagnostic codes without leaking upstream text',async()=>{
 await withKey('test-only',()=>assert.rejects(()=>generateImage('test',512,512,signal(),async()=>Response.json({errors:[{code:6003,message:'private token'},{code:'private token'}]},{status:400})),error=>{
  assert.match(error.message,/400/);assert.match(error.message,/6003/);assert.equal(error.message.includes('private token'),false);return true;
 }));
});
