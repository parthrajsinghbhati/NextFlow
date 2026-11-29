import { planGraph, type Graph, type GraphNode } from './graph';
export type NodeResult = { status: 'completed' | 'failed' | 'blocked'; output?: string; error?: string };
export interface EngineDependencies {
  execute(node: GraphNode, inputs: Record<string, unknown>, signal: AbortSignal): Promise<string>;
  record(node: GraphNode, status: 'running' | NodeResult['status'], inputs: Record<string, unknown>, result?: NodeResult): Promise<void>;
}
export function executionScope(graph: Graph, requested: string[]): Set<string> {
  const parents = new Map(graph.nodes.map(n => [n.id, [] as string[]]));
  for (const edge of graph.edges) parents.get(edge.target)!.push(edge.source);
  const included = new Set<string>();
  const add = (id: string) => {
    if (!parents.has(id)) throw new Error('Unknown selected node');
    if (included.has(id)) return;
    included.add(id); for (const parent of parents.get(id)!) add(parent);
  };
  requested.forEach(add); return included;
}
export async function executeGraph(graph: Graph, requested: string[], deps: EngineDependencies, signal: AbortSignal, concurrency = 2) {
  const levels = planGraph(graph), scope = executionScope(graph,requested);
  const incoming = new Map(graph.nodes.map(n => [n.id, [] as Graph['edges']]));
  for (const edge of graph.edges) incoming.get(edge.target)!.push(edge);
  const results = new Map<string,NodeResult>();
  for (const level of levels) {
    const active = level.filter(n => scope.has(n.id));
    for (let offset=0; offset<active.length; offset+=concurrency) {
      signal.throwIfAborted();
      const settled = await Promise.allSettled(active.slice(offset,offset+concurrency).map(async node => {
        const edges = incoming.get(node.id)!;
        const inputs: Record<string,unknown> = {...node.data};
        for (const edge of edges) delete inputs[edge.targetHandle];
        if (edges.some(e => results.get(e.source)?.status !== 'completed')) {
          const result: NodeResult = {status:'blocked',error:'A required upstream node failed'};
          results.set(node.id,result); await deps.record(node,'blocked',inputs,result); return;
        }
        for (const edge of edges) {
          const value = results.get(edge.source)!.output!;
          if (edge.targetHandle === 'images') inputs.images = [...(inputs.images as string[] || []),value];
          else inputs[edge.targetHandle] = value;
        }
        await deps.record(node,'running',inputs);
        let result: NodeResult;
        try {
          signal.throwIfAborted();
          const output = await deps.execute(node,inputs,signal);
          signal.throwIfAborted();
          result = {status:'completed',output};
        } catch (error) {
          if (signal.aborted) throw error;
          result = {status:'failed',error:error instanceof Error ? error.message : 'Node execution failed'};
        }
        await deps.record(node,result.status,inputs,result); results.set(node.id,result);
      }));
      const failure = settled.find((result): result is PromiseRejectedResult => result.status === 'rejected');
      if (failure) throw failure.reason;
    }
  }
  return {status:[...results.values()].some(r=>r.status !== 'completed') ? 'failed' as const : 'completed' as const,results};
}
