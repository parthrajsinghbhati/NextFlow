const {test}=require('node:test');const assert=require('node:assert/strict');
const {generateImage}=require('../lib/workflow/imageProvider.ts');
async function withKey(key,fn){const before=process.env.POLLINATIONS_API_KEY;if(key===undefined)delete process.env.POLLINATIONS_API_KEY;else process.env.POLLINATIONS_API_KEY=key;try{await fn();}finally{if(before===undefined)delete process.env.POLLINATIONS_API_KEY;else process.env.POLLINATIONS_API_KEY=before;}}
const signal=()=>new AbortController().signal;
test('image generation fails clearly before contacting a provider when a secret key is missing',async()=>{
 for(const key of [undefined,'pk_public'])await withKey(key,()=>assert.rejects(()=>generateImage('test',512,512,signal(),async()=>{throw Error('must not call');}),/not configured/));
});
test('image generation uses the maintained endpoint with a header secret and bounded response',async()=>{
 await withKey('sk_test-only',async()=>{
  const output=await generateImage('a blue circle',512,768,signal(),async(url,init)=>{
   assert.equal(url.origin,'https://gen.pollinations.ai');assert.equal(url.pathname,'/image/a%20blue%20circle');assert.equal(url.searchParams.get('model'),'flux');assert.equal(url.searchParams.get('height'),'768');assert.equal(url.searchParams.get('key'),null);
   assert.equal(init.headers.Authorization,'Bearer sk_test-only');assert.equal(init.redirect,'error');return new Response('image-bytes',{headers:{'Content-Type':'image/jpeg'}});
  });assert.equal(output.toString(),'image-bytes');
 });
});
test('provider permission, balance, rate and outage errors stay distinct and are never retried automatically',async()=>{
 await withKey('sk_test-only',async()=>{
  for(const [status,message]of [[401,/API key/],[403,/permission/],[402,/balance/],[429,/rate limit/],[503,/temporarily unavailable/]]){
   let requests=0;
   await assert.rejects(()=>generateImage('test',512,512,signal(),async()=>{requests++;return new Response('private upstream diagnostics',{status});}),message);
   assert.equal(requests,1);
  }
 });
});
test('provider success with HTML is rejected as an invalid image response',async()=>{
 await withKey('sk_test-only',()=>assert.rejects(()=>generateImage('test',512,512,signal(),async()=>new Response('<html>error</html>',{headers:{'Content-Type':'text/html'}})),/invalid image response/));
});
