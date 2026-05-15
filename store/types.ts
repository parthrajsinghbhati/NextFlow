import { Node, Edge, OnNodesChange, OnEdgesChange, OnConnect } from '@xyflow/react';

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
  snapshotNodes?: AppNode[];
  snapshotEdges?: Edge[];
};

export type Snapshot = {
  nodes: AppNode[];
  edges: Edge[];
};

export interface WorkflowState {
  nodes: AppNode[];
  edges: Edge[];
  workflowId: string;
  workflowHistory: WorkflowHistoryEntry[];
  selectedNodes: string[];
  undoStack: Snapshot[];
  redoStack: Snapshot[];

  previewRunId: string | null;
  originalSnapshot: Snapshot | null;
  lastRunCompletedAt: number | null;

  onNodesChange: OnNodesChange<AppNode>;
  onEdgesChange: OnEdgesChange;
  onConnect: OnConnect;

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
  setNodeExecutionState: (nodeId: string, state: 'idle' | 'pending' | 'running' | 'success' | 'error', error?: string, output?: any) => void;
  addHistoryEntry: (run: WorkflowHistoryEntry) => void;
  setNodesAndEdges: (nodes: AppNode[], edges: Edge[]) => void;
  setPreviewRun: (run: WorkflowHistoryEntry | any | null) => void;
  applyPreview: () => void;
}
