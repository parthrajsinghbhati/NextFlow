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
};

type Snapshot = {
  nodes: AppNode[];
  edges: Edge[];
};

interface WorkflowState {
  // State
  nodes: AppNode[];
  edges: Edge[];
  workflowHistory: WorkflowHistoryEntry[];
  selectedNodes: string[];
  undoStack: Snapshot[];
  redoStack: Snapshot[];

  // React Flow native handlers
  onNodesChange: OnNodesChange<AppNode>;
  onEdgesChange: OnEdgesChange;
  onConnect: OnConnect;

  // Actions
  addNode: (type: string, position: { x: number, y: number }, id?: string, data?: any) => void;
  updateNodeData: (nodeId: string, data: any) => void;
  removeNode: (nodeId: string) => void;
  addEdge: (edge: Edge | any) => void;
  removeEdge: (edgeId: string) => void;
  setSelectedNodes: (ids: string[]) => void;
  undo: () => void;
  redo: () => void;
  saveSnapshot: () => void;
  runWorkflow: (scope: 'full' | 'selected' | 'single', nodeId?: string) => Promise<void>;
  setNodeExecutionState: (nodeId: string, state: 'idle' | 'running' | 'success' | 'error', error?: string, output?: any) => void;
  addHistoryEntry: (run: WorkflowHistoryEntry) => void;
  setNodesAndEdges: (nodes: AppNode[], edges: Edge[]) => void;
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
  workflowHistory: [],
  selectedNodes: [],
  undoStack: [],
  redoStack: [],

  onNodesChange: (changes) => {
    set({
      nodes: applyNodeChanges(changes, get().nodes),
      selectedNodes: get().nodes.filter(n => n.selected).map(n => n.id)
    });
  },

  onEdgesChange: (changes) => {
    set({
      edges: applyEdgeChanges(changes, get().edges),
    });
  },

  onConnect: (connection) => {
    get().saveSnapshot();
    const { nodes, edges } = get();
    const targetNode = nodes.find((n) => n.id === connection.target);
    
    if (targetNode) {
      // Check for cycles before adding the edge
      const simulatedEdges = [...edges, connection as Edge];
      const hasCycleNow = hasCycle(targetNode, nodes, simulatedEdges);
      if (hasCycleNow) {
        console.warn("Cycle detected, connection rejected.");
        return;
      }
    }
    
    set({ edges: rfAddEdge(connection, get().edges) });
  },

  addNode: (type, position, id, data) => {
    get().saveSnapshot();
    const newNode: AppNode = {
      id: id || `${type}-${uuidv4().split('-')[0]}`,
      type,
      position,
      data: data || { executionState: 'idle' },
    };
    set({ nodes: [...get().nodes, newNode] });
  },

  updateNodeData: (nodeId, data) => {
    // We don't want to save a snapshot on every keystroke if it's text data, 
    // but for simplicity in this implementation we'll just update it without snapshotting
    // or handle snapshotting in the component.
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
    // Keep last 50 snapshots
    const newStack = [...undoStack, { nodes, edges }].slice(-50);
    set({ undoStack: newStack, redoStack: [] });
  },

  undo: () => {
    const { undoStack, nodes, edges, redoStack } = get();
    if (undoStack.length === 0) return;
    
    const previousState = undoStack[undoStack.length - 1];
    const newUndoStack = undoStack.slice(0, -1);
    
    set({
      nodes: previousState.nodes,
      edges: previousState.edges,
      undoStack: newUndoStack,
      redoStack: [...redoStack, { nodes, edges }],
    });
  },

  redo: () => {
    const { redoStack, nodes, edges, undoStack } = get();
    if (redoStack.length === 0) return;
    
    const nextState = redoStack[redoStack.length - 1];
    const newRedoStack = redoStack.slice(0, -1);
    
    set({
      nodes: nextState.nodes,
      edges: nextState.edges,
      redoStack: newRedoStack,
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
                ...(error ? { error } : {}),
                ...(output ? { output } : {})
              } 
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

  runWorkflow: async (scope, nodeId) => {
    const { nodes, edges, setNodeExecutionState } = get();
    
    let targetNodeIds: string[] = [];
    if (scope === 'single' && nodeId) {
      targetNodeIds = [nodeId];
    } else if (scope === 'selected') {
      targetNodeIds = get().selectedNodes;
    } else {
      targetNodeIds = nodes.map(n => n.id);
    }

    if (targetNodeIds.length === 0) return;

    // Set running state
    targetNodeIds.forEach(id => setNodeExecutionState(id, 'running'));

    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workflowId: 'default', // Using a default ID or handle proper persistence
          scope,
          nodeIds: targetNodeIds,
          nodes,
          edges
        })
      });

      if (!res.ok) throw new Error('Run failed to start');
      
      const data = await res.json();
      console.log('Run finished', data);
      
      if (data.finalNodes) {
        set({
          nodes: get().nodes.map(n => {
            const finalNode = data.finalNodes.find((fn: any) => fn.id === n.id);
            if (finalNode) {
              return { ...n, data: { ...n.data, ...finalNode.data } };
            }
            return n;
          })
        });
      }
      
    } catch (err) {
      console.error(err);
      targetNodeIds.forEach(id => setNodeExecutionState(id, 'error', 'Failed to execute workflow'));
    }
  }
}));
