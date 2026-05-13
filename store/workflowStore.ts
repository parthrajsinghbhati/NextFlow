import { create } from 'zustand';
import { 
  Node, 
  Edge, 
  OnNodesChange, 
  OnEdgesChange, 
  OnConnect,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge as rfAddEdge,
  getOutgoers
} from '@xyflow/react';
import { v4 as uuidv4 } from 'uuid';

export type AppNode = Node;

export type NodeExecutionType = {
  id: string;
  nodeId: string;
  nodeType: string;
  status: string;
  inputData?: any;
  outputData?: any;
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
};

export type WorkflowHistoryEntry = {
  id: string;
  workflowId: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  executions: NodeExecutionType[];
  // Optional snapshot for restore
  snapshotNodes?: AppNode[];
  snapshotEdges?: Edge[];
};

type Snapshot = {
  nodes: AppNode[];
  edges: Edge[];
};

// Approximate node dimensions (px) for collision detection
const NODE_WIDTH  = 260;
const NODE_HEIGHT = 220;
const GRID_STEP   = 20;

/** Find the first grid-aligned position that doesn't overlap any existing node. */
function findFreePosition(
  preferred: { x: number; y: number },
  existing: AppNode[]
): { x: number; y: number } {
  const snap = (v: number) => Math.round(v / GRID_STEP) * GRID_STEP;
  const overlaps = (x: number, y: number) =>
    existing.some(
      (n) =>
        Math.abs(n.position.x - x) < NODE_WIDTH + 20 &&
        Math.abs(n.position.y - y) < NODE_HEIGHT + 20
    );

  let x = snap(preferred.x);
  let y = snap(preferred.y);
  if (!overlaps(x, y)) return { x, y };

  // Spiral outward in grid steps until a free spot is found
  for (let radius = 1; radius <= 20; radius++) {
    const candidates = [
      { x: x + radius * (NODE_WIDTH + GRID_STEP), y },
      { x: x - radius * (NODE_WIDTH + GRID_STEP), y },
      { x, y: y + radius * (NODE_HEIGHT + GRID_STEP) },
      { x, y: y - radius * (NODE_HEIGHT + GRID_STEP) },
      { x: x + radius * (NODE_WIDTH + GRID_STEP), y: y + radius * (NODE_HEIGHT + GRID_STEP) },
      { x: x - radius * (NODE_WIDTH + GRID_STEP), y: y + radius * (NODE_HEIGHT + GRID_STEP) },
    ];
    for (const c of candidates) {
      if (!overlaps(c.x, c.y)) return c;
    }
  }
  // Fallback: offset the preferred position
  return { x: x + NODE_WIDTH + GRID_STEP, y: y + NODE_HEIGHT + GRID_STEP };
}

interface WorkflowState {
  // State
  nodes: AppNode[];
  edges: Edge[];
  workflowId: string;
  workflowHistory: WorkflowHistoryEntry[];
  selectedNodes: string[];
  undoStack: Snapshot[];
  redoStack: Snapshot[];

  // History Preview
  previewRunId: string | null;
  originalSnapshot: Snapshot | null;

  // React Flow native handlers
  onNodesChange: OnNodesChange<AppNode>;
  onEdgesChange: OnEdgesChange;
  onConnect: OnConnect;

  // Actions
  addNode: (type: string, position: { x: number; y: number }, id?: string, data?: any) => void;
  updateNodeData: (nodeId: string, data: any) => void;
  removeNode: (nodeId: string) => void;
  addEdge: (edge: Edge | any) => void;
  removeEdge: (edgeId: string) => void;
  setSelectedNodes: (ids: string[]) => void;
  undo: () => void;
  redo: () => void;
  saveSnapshot: () => void;
  setWorkflowId: (id: string) => void;
  runWorkflow: (scope: 'full' | 'selected' | 'single', nodeId?: string) => Promise<void>;
  setNodeExecutionState: (nodeId: string, state: 'idle' | 'running' | 'success' | 'error', error?: string, output?: any) => void;
  addHistoryEntry: (run: WorkflowHistoryEntry) => void;
  setNodesAndEdges: (nodes: AppNode[], edges: Edge[]) => void;
  setPreviewRun: (run: WorkflowHistoryEntry | any | null) => void;
  applyPreview: () => void;
}

// Cycle detection utility
const hasCycle = (node: AppNode, nodes: AppNode[], edges: Edge[], visited = new Set<string>()): boolean => {
  if (visited.has(node.id)) return true;
  visited.add(node.id);
  const outgoers = getOutgoers(node, nodes, edges);
  for (const outgoer of outgoers) {
    if (hasCycle(outgoer, nodes, edges, new Set(visited))) return true;
  }
  return false;
};

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  nodes: [],
  edges: [],
  workflowId: 'default',
  workflowHistory: [],
  selectedNodes: [],
  undoStack: [],
  redoStack: [],
  previewRunId: null,
  originalSnapshot: null,

  onNodesChange: (changes) => {
    set({
      nodes: applyNodeChanges(changes, get().nodes),
      selectedNodes: get().nodes.filter(n => n.selected).map(n => n.id)
    });
  },

  onEdgesChange: (changes) => {
    set({ edges: applyEdgeChanges(changes, get().edges) });
  },

  onConnect: (connection) => {
    get().saveSnapshot();
    const { nodes, edges } = get();
    const targetNode = nodes.find((n) => n.id === connection.target);
    if (targetNode) {
      const simulatedEdges = [...edges, connection as Edge];
      if (hasCycle(targetNode, nodes, simulatedEdges)) {
        return;
      }
    }
    set({ edges: rfAddEdge(connection, get().edges) });
  },

  addNode: (type, preferredPosition, id, data) => {
    get().saveSnapshot();
    const position = findFreePosition(preferredPosition, get().nodes);
    const newNode: AppNode = {
      id: id || `${type}-${uuidv4().split('-')[0]}`,
      type,
      position,
      data: data || { executionState: 'idle' },
    };
    set({ nodes: [...get().nodes, newNode] });
  },

  updateNodeData: (nodeId, data) => {
    set({
      nodes: get().nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, ...data } } : node
      ),
    });
  },

  removeNode: (nodeId) => {
    get().saveSnapshot();
    set({
      nodes: get().nodes.filter((node) => node.id !== nodeId),
      edges: get().edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId),
      selectedNodes: get().selectedNodes.filter((id) => id !== nodeId),
    });
  },

  addEdge: (edge) => {
    get().saveSnapshot();
    set({ edges: rfAddEdge(edge, get().edges) });
  },

  removeEdge: (edgeId) => {
    get().saveSnapshot();
    set({ edges: get().edges.filter((edge) => edge.id !== edgeId) });
  },

  setSelectedNodes: (ids) => {
    set({ selectedNodes: ids });
  },

  saveSnapshot: () => {
    const { nodes, edges, undoStack } = get();
    const newStack = [...undoStack, { nodes, edges }].slice(-50);
    set({ undoStack: newStack, redoStack: [] });
  },

  undo: () => {
    const { undoStack, nodes, edges, redoStack } = get();
    if (undoStack.length === 0) return;
    const previousState = undoStack[undoStack.length - 1];
    set({
      nodes: previousState.nodes,
      edges: previousState.edges,
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack, { nodes, edges }],
    });
  },

  redo: () => {
    const { redoStack, nodes, edges, undoStack } = get();
    if (redoStack.length === 0) return;
    const nextState = redoStack[redoStack.length - 1];
    set({
      nodes: nextState.nodes,
      edges: nextState.edges,
      redoStack: redoStack.slice(0, -1),
      undoStack: [...undoStack, { nodes, edges }],
    });
  },

  setNodeExecutionState: (nodeId, state, error, output) => {
    set({
      nodes: get().nodes.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: {
                ...node.data,
                executionState: state,
                ...(error  !== undefined ? { error  } : {}),
                ...(output !== undefined ? { output } : {}),
              },
            }
          : node
      ),
    });
  },

  addHistoryEntry: (run) => {
    set({ workflowHistory: [run, ...get().workflowHistory] });
  },

  setNodesAndEdges: (nodes, edges) => {
    set({ nodes, edges, undoStack: [], redoStack: [] });
  },

  setWorkflowId: (id) => {
    set({ workflowId: id });
  },

  setPreviewRun: (run) => {
    const { nodes, edges, previewRunId, originalSnapshot } = get();
    
    if (run === null) {
      if (originalSnapshot) {
        set({ nodes: originalSnapshot.nodes, edges: originalSnapshot.edges, previewRunId: null, originalSnapshot: null });
      }
      return;
    }

    if (run.id === previewRunId) return;

    const newOriginalSnapshot = originalSnapshot || { nodes, edges };

    let previewNodes = newOriginalSnapshot.nodes;
    let previewEdges = newOriginalSnapshot.edges;

    if (run.snapshotNodes && run.snapshotEdges) {
      previewNodes = run.snapshotNodes.map((node: any) => {
        const exec = run.executions.find((e: any) => e.nodeId === node.id);
        if (exec) {
          return {
            ...node,
            data: {
              ...node.data,
              executionState: exec.status === 'completed' ? 'success' : exec.status === 'failed' ? 'error' : 'idle',
              output: exec.outputData?.output ?? node.data.output,
              error: exec.error,
            }
          };
        }
        return node;
      });
      previewEdges = run.snapshotEdges;
    } else if (run.executions && run.executions.length > 0) {
      // Fallback for older runs without snapshots
      // Try to reconstruct status overlay on current nodes, or create nodes from executions
      previewNodes = run.executions.map((exec: any, idx: number) => {
        const existing = newOriginalSnapshot.nodes.find(n => n.id === exec.nodeId);
        return {
          id: exec.nodeId,
          type: exec.nodeType,
          position: existing?.position || { x: 100 + (idx % 3) * 300, y: 100 + Math.floor(idx / 3) * 200 },
          data: {
            ...(existing?.data || exec.inputData || {}),
            executionState: exec.status === 'completed' ? 'success' : exec.status === 'failed' ? 'error' : 'idle',
            output: exec.outputData?.output,
            error: exec.error,
          }
        };
      });
    }

    set({ nodes: previewNodes, edges: previewEdges, previewRunId: run.id, originalSnapshot: newOriginalSnapshot });
  },

  applyPreview: () => {
    const { previewRunId } = get();
    if (!previewRunId) return;
    get().saveSnapshot();
    set({ previewRunId: null, originalSnapshot: null });
  },

  runWorkflow: async (scope, nodeId) => {
    const { nodes, edges, workflowId, setNodeExecutionState } = get();

    let targetNodeIds: string[] = [];
    if (scope === 'single' && nodeId) {
      targetNodeIds = [nodeId];
    } else if (scope === 'selected') {
      targetNodeIds = get().selectedNodes;
    } else {
      // Only include nodes that are actually connected (have at least one edge)
      const connectedNodeIds = new Set<string>();
      edges.forEach((e: any) => { connectedNodeIds.add(e.source); connectedNodeIds.add(e.target); });
      targetNodeIds = nodes.filter(n => connectedNodeIds.has(n.id)).map(n => n.id);
    }

    if (targetNodeIds.length === 0) return;

    // Mark ONLY the directly targeted nodes as running (not all ancestors)
    // Ancestors will be marked running only when they actually begin executing
    set({
      nodes: get().nodes.map(n => {
        if (!targetNodeIds.includes(n.id)) return n;
        const clearImages = n.type === 'llm' ? { images: undefined } : {};
        return { ...n, data: { ...n.data, ...clearImages, executionState: 'running', error: undefined, output: undefined } };
      }),
    });

    try {
      // Build a clean copy: clear accumulated images from LLM nodes but preserve all other data (including text)
      const cleanedNodes = nodes.map((n: any) =>
        n.type === 'llm' ? { ...n, data: { ...n.data, images: undefined } } : n
      );

      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workflowId,
          scope,
          nodeIds: targetNodeIds,
          nodes: cleanedNodes,
          edges,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || 'Run failed');
      }

      const data = await res.json();

      if (data.finalNodes) {
        set({
          nodes: get().nodes.map(n => {
            const finalNode = data.finalNodes.find((fn: any) => fn.id === n.id);
            if (finalNode) {
              // Strip images out so they don't persist in client state and accumulate next run
              const { images: _images, ...cleanData } = finalNode.data ?? {};
              return { ...n, data: { ...n.data, ...cleanData } };
            }
            return n;
          }),
        });
      }

    } catch (err: any) {
      targetNodeIds.forEach(id =>
        setNodeExecutionState(id, 'error', err?.message || 'Failed to execute workflow')
      );
    }
  },
}));
