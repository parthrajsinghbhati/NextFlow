import { z } from 'zod';
import { models, normalizeModel, IMAGE_MODEL } from './models';

export const nodeTypes = ['text', 'uploadImage', 'uploadVideo', 'llm', 'cropImage', 'extractFrame'] as const;
export type NodeType = typeof nodeTypes[number];
export type PortType = 'text' | 'image' | 'video' | 'number';
const text = z.string().max(32_000);
const media = z.string().max(2_048);
const percent = z.coerce.number().finite().min(0).max(100);
const dataSchema = z.object({
  text: text.optional(), image_url: media.optional(), video_url: media.optional(),
  model: z.preprocess(normalizeModel,z.enum(models)).optional(), system_prompt: text.optional(), user_message: text.optional(),
  timestamp: z.union([z.number().finite().min(0).max(86_400), z.string().max(12).regex(/^\d+(?::[0-5]\d){0,2}(?:\.\d+)?$/)]).optional(),
  x_percent: percent.optional(), y_percent: percent.optional(), width_percent: percent.optional(), height_percent: percent.optional(),
  img_width: z.number().int().min(256).max(1024).optional(), img_height: z.number().int().min(256).max(1024).optional(),
});
export const nodeSchema = z.object({
  id: z.string().min(1).max(100), type: z.enum(nodeTypes),
  position: z.object({ x: z.number().finite(), y: z.number().finite() }),
  data: dataSchema,
});
export const edgeSchema = z.object({
  // Older React Flow IDs concatenate both node IDs and handles; preserve those drafts.
  id: z.string().min(1).max(512), source: z.string().min(1).max(100), target: z.string().min(1).max(100),
  sourceHandle: z.string().max(100).nullish(), targetHandle: z.string().min(1).max(100),
});
export type GraphNode = z.infer<typeof nodeSchema>;
export type GraphEdge = z.infer<typeof edgeSchema>;
export type Graph = { nodes: GraphNode[]; edges: GraphEdge[] };

const ports: Record<NodeType, Record<string, PortType>> = {
  text: {}, uploadImage: {}, uploadVideo: {},
  llm: { system_prompt: 'text', user_message: 'text', images: 'image' },
  cropImage: { image_url: 'image', x_percent: 'number', y_percent: 'number', width_percent: 'number', height_percent: 'number' },
  extractFrame: { video_url: 'video', timestamp: 'number' },
};
export function outputType(node: Pick<GraphNode, 'type' | 'data'>): PortType {
  if (node.type === 'uploadVideo') return 'video';
  if (['uploadImage', 'cropImage', 'extractFrame'].includes(node.type) || (node.type === 'llm' && normalizeModel(node.data.model) === IMAGE_MODEL)) return 'image';
  return 'text';
}
export function canConnect(source: Pick<GraphNode, 'type' | 'data'>, target: Pick<GraphNode, 'type' | 'data'>, handle: string): boolean {
  const input = ports[target.type]?.[handle];
  if (target.type === 'llm' && normalizeModel(target.data.model) === IMAGE_MODEL && handle !== 'user_message') return false;
  const output = outputType(source);
  return input !== undefined && (input === output || (input === 'number' && output === 'text'));
}

export function planGraph(graph: Graph): GraphNode[][] {
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  if (byId.size !== graph.nodes.length) throw new Error('Node IDs must be unique');
  const edgeIds = new Set<string>(), scalarPorts = new Set<string>();
  const outgoing = new Map(graph.nodes.map(n => [n.id, [] as string[]]));
  const degree = new Map(graph.nodes.map(n => [n.id, 0]));
  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) throw new Error('Edge IDs must be unique');
    edgeIds.add(edge.id);
    const source = byId.get(edge.source), target = byId.get(edge.target);
    if (!source || !target) throw new Error('Every edge must reference existing nodes');
    if (!canConnect(source, target, edge.targetHandle)) throw new Error(`The ${outputType(source)} output cannot connect to ${edge.targetHandle.replaceAll('_',' ')} on ${target.type}. Choose a matching input or remove this connection.`);
    if (edge.sourceHandle && !['output', source.type === 'uploadVideo' ? 'video_url' : 'output'].includes(edge.sourceHandle)) throw new Error('Unknown output handle');
    const key = `${edge.target}:${edge.targetHandle}`;
    if (edge.targetHandle !== 'images' && scalarPorts.has(key)) throw new Error('Only one connection is allowed per input');
    scalarPorts.add(key);
    outgoing.get(edge.source)!.push(edge.target);
    degree.set(edge.target, degree.get(edge.target)! + 1);
  }
  let ready = graph.nodes.filter(n => degree.get(n.id) === 0);
  const levels: GraphNode[][] = [];
  let visited = 0;
  while (ready.length) {
    levels.push(ready); visited += ready.length;
    const next: GraphNode[] = [];
    for (const node of ready) for (const target of outgoing.get(node.id)!) {
      degree.set(target, degree.get(target)! - 1);
      if (degree.get(target) === 0) next.push(byId.get(target)!);
    }
    ready = next;
  }
  if (visited !== graph.nodes.length) throw new Error('Workflow must not contain a cycle');
  return levels;
}
/** Structural parsing lets an existing invalid draft open for repair. Saves/runs stay strict. */
export const draftGraphSchema = z.object({ nodes: z.array(nodeSchema).max(100), edges: z.array(edgeSchema).max(300) });
export const graphSchema = draftGraphSchema.superRefine((graph, ctx) => {
  try { planGraph(graph); } catch (error) { ctx.addIssue({ code: 'custom', message: (error as Error).message }); }
});
export const runSchema = z.object({
  workflowId: z.string().uuid(), scope: z.enum(['full', 'selected', 'single']),
  nodeIds: z.array(z.string().min(1).max(100)).min(1).max(100),
  idempotencyKey: z.string().uuid(),
}).merge(z.object({ nodes: z.array(nodeSchema).min(1).max(100), edges: z.array(edgeSchema).max(300) })).superRefine((body, ctx) => {
  const parsed = graphSchema.safeParse(body);
  if (!parsed.success) for (const issue of parsed.error.issues) ctx.addIssue({code:'custom',message:issue.message,path:issue.path});
  const ids = new Set(body.nodes.map(n => n.id));
  if (new Set(body.nodeIds).size !== body.nodeIds.length || body.nodeIds.some(id => !ids.has(id))) ctx.addIssue({ code: 'custom', message: 'Invalid execution scope' });
  if (body.scope === 'single' && body.nodeIds.length !== 1) ctx.addIssue({ code: 'custom', message: 'Single-node scope requires one node' });
});

/** Runtime outputs never belong in a saved graph. Connected inputs are rebuilt for every run. */
export function cleanGraph(input: unknown): Graph { return graphSchema.parse(input); }

/** Compare executable inputs, not canvas coordinates or JSON object-key order. */
export function executionGraphKey(graph: Graph): string {
  const stable = (value: unknown): unknown => Array.isArray(value) ? value.map(stable) :
    value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([key,item])=>[key,stable(item)])) : value;
  const inputs = new Map<string,{target:string;handle:string;sources:string[]}>();
  for(const edge of graph.edges) {
    const key=JSON.stringify([edge.target,edge.targetHandle]);
    if(!inputs.has(key)) inputs.set(key,{target:edge.target,handle:edge.targetHandle,sources:[]});
    // Image input order is meaningful. Preserve it within each input port.
    inputs.get(key)!.sources.push(edge.source);
  }
  return JSON.stringify(stable({
    nodes:graph.nodes.map(({id,type,data})=>({id,type,data})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),
    inputs:[...inputs.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,input])=>input),
  }));
}
