const { test }=require('node:test');
const assert=require('node:assert/strict');
const {readJson}=require('../lib/http.ts');
test('bounds streamed JSON even without a content-length header',async()=>{
 await assert.rejects(()=>readJson(new Request('http://local',{method:'POST',body:JSON.stringify({text:'x'.repeat(100)})}),20),e=>e.status===413);
});
test('malformed JSON is a client error',async()=>{
 await assert.rejects(()=>readJson(new Request('http://local',{method:'POST',body:'{'})),e=>e.status===400);
});
