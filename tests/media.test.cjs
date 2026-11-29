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
