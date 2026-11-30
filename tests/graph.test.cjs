const { test } = require('node:test');
const assert = require('node:assert/strict');
const { graphSchema, planGraph, canConnect, runSchema } = require('../lib/workflow/graph.ts');
const { draftGraphSchema } = require('../lib/workflow/graph.ts');
const node = (id, type='llm', data={}) => ({id,type,data,position:{x:0,y:0}});
const edge = (id,source,target,targetHandle='user_message') => ({id,source,target,targetHandle});
test('rejects cycles, dangling edges, duplicate IDs and scalar fan-in', () => {
  for (const graph of [
    {nodes:[node('a'),node('b')],edges:[edge('1','a','b'),edge('2','b','a')]},
    {nodes:[node('a')],edges:[edge('1','missing','a')]},
    {nodes:[node('a'),node('a')],edges:[]},
    {nodes:[node('a'),node('b'),node('c')],edges:[edge('1','a','c'),edge('2','b','c')]},
  ]) assert.equal(graphSchema.safeParse(graph).success,false);
});
test('plans a diamond with image fan-in and preserves independent levels', () => {
  const graph={nodes:[node('a','uploadImage'),node('b','uploadImage'),node('c')],edges:[edge('1','a','c','images'),edge('2','b','c','images')]};
  assert.deepEqual(planGraph(graph).map(level=>level.map(n=>n.id)),[['a','b'],['c']]);
});
test('image-generating LLM has image output and cannot connect to a text port', () => {
  const source=node('a','llm',{model:'pollinations-flux'}), target=node('b');
  assert.equal(canConnect(source,target,'images'),true);
  assert.equal(canConnect(source,target,'user_message'),false);
});
test('persistence strips runtime output, errors and image collections', () => {
  const graph=graphSchema.parse({nodes:[node('a','llm',{output:'large output',images:['old'],executionState:'running',error:'old'})],edges:[]});
  assert.deepEqual(graph.nodes[0].data,{});
});
test('run validation rejects fallback IDs, unknown nodes and oversized graphs', () => {
  const body={workflowId:'default',scope:'single',nodeIds:['a'],idempotencyKey:crypto.randomUUID(),nodes:[node('a')],edges:[]};
  assert.equal(runSchema.safeParse(body).success,false);
  assert.equal(runSchema.safeParse({...body,workflowId:crypto.randomUUID(),nodeIds:['missing']}).success,false);
  assert.equal(graphSchema.safeParse({nodes:Array.from({length:101},(_,i)=>node(String(i))),edges:[]}).success,false);
});
test('saved retired model IDs migrate to the current catalog',()=>{
 const result=graphSchema.parse({nodes:[node('a','llm',{model:'llama3-8b-8192'}),node('b','llm',{model:'meta-llama/llama-4-scout-17b-16e-instruct'})],edges:[]});
 assert.equal(result.nodes[0].data.model,'openai/gpt-oss-20b');assert.equal(result.nodes[1].data.model,'qwen/qwen3.8-27b');
 assert.equal(graphSchema.safeParse({nodes:[node('a','llm',{model:'arbitrary-provider-model'})],edges:[]}).success,false);
});
test('a text node cannot impersonate an image executor using a model field',()=>{
 const source=node('a','text',{model:'pollinations-flux',text:'/api/assets/someone-else'}),target=node('b');
 assert.equal(canConnect(source,target,'images'),false);
});
test('legacy generated connection IDs remain readable and saveable without relaxing node limits',()=>{
 const source='text-'+crypto.randomUUID(),target='llm-'+crypto.randomUUID();
 const id=`xy-edge__${source}output-${target}user_message`;
 assert.ok(id.length>100);
 const graph={nodes:[node(source,'text'),node(target)],edges:[{...edge(id,source,target),sourceHandle:'output'}]};
 assert.equal(graphSchema.parse(graph).edges[0].id,id);
 assert.equal(graphSchema.safeParse({...graph,edges:[{...graph.edges[0],id:'x'.repeat(513)}]}).success,false);
 assert.equal(graphSchema.safeParse({nodes:[node('x'.repeat(101))],edges:[]}).success,false);
});
test('invalid stored connections can open for repair but cannot pass save or run validation',()=>{
 const graph={nodes:[node('text','text'),node('llm')],edges:[edge('bad','text','llm','images')]};
 assert.equal(draftGraphSchema.parse(graph).edges[0].id,'bad');
 const result=graphSchema.safeParse(graph);assert.equal(result.success,false);
 assert.match(result.error.issues[0].message,/text output.*images/);
});
