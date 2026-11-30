import { Node, Edge, OnNodesChange, OnEdgesChange, OnConnect } from '@xyflow/react';
export type AppNode = Node;
export type NodeExecutionType = {
  id:string; nodeId:string; nodeType:string; status:string;
  inputData?:Record<string,unknown>; outputData?:{output?:string}; error?:string;
  startedAt?:string; completedAt?:string;
};
export type WorkflowHistoryEntry = {
  id:string; workflowId:string; status:string; createdAt:string; updatedAt:string;
  executions:NodeExecutionType[]; snapshotNodes?:AppNode[]; snapshotEdges?:Edge[];
};
export type Snapshot = {nodes:AppNode[];edges:Edge[]};
export interface WorkflowState {
  nodes:AppNode[];edges:Edge[];workflowId:string;workflowHistory:WorkflowHistoryEntry[];
  selectedNodes:string[];undoStack:Snapshot[];redoStack:Snapshot[];
  previewRunId:string|null;previewGraph:Snapshot|null;lastRunCompletedAt:number|null;
  isRunning:boolean;activeRunId:string|null;runError:string|null;runNotice:string|null;
  onNodesChange:OnNodesChange<AppNode>;onEdgesChange:OnEdgesChange;onConnect:OnConnect;
  addNode:(type:string,position:{x:number;y:number},id?:string,data?:Record<string,unknown>)=>void;
  updateNodeData:(nodeId:string,data:Record<string,unknown>)=>void;
  removeNode:(nodeId:string)=>void;addEdge:(edge:Edge)=>void;removeEdge:(edgeId:string)=>void;
  setSelectedNodes:(ids:string[])=>void;undo:()=>void;redo:()=>void;saveSnapshot:()=>void;
  setWorkflowId:(id:string)=>void;
  runWorkflow:(scope:'full'|'selected'|'single',nodeId?:string)=>Promise<void>;
  resumeRun:(runId:string)=>Promise<void>;cancelRun:()=>Promise<void>;
  setNodeExecutionState:(nodeId:string,state:'idle'|'pending'|'running'|'success'|'error',error?:string,output?:unknown)=>void;
  addHistoryEntry:(run:WorkflowHistoryEntry)=>void;
  setNodesAndEdges:(nodes:AppNode[],edges:Edge[])=>void;
  importGraph:(graph:unknown)=>void;
  setPreviewRun:(run:WorkflowHistoryEntry|null)=>void;applyPreview:()=>void;
}
