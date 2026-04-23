import { create } from 'zustand';
import { Node, Edge, OnNodesChange, OnEdgesChange, OnConnect } from '@xyflow/react';

export type AppNode = Node;

export type WorkflowHistory = {
  id: string;
  status: string;
  startedAt: Date;
};

interface WorkflowState {
  nodes: AppNode[];
  edges: Edge[];
  workflowHistory: WorkflowHistory[];
  onNodesChange: OnNodesChange<AppNode>;
  onEdgesChange: OnEdgesChange;
  onConnect: OnConnect;
}

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  nodes: [],
  edges: [],
  workflowHistory: [],
  onNodesChange: (changes) => {},
  onEdgesChange: (changes) => {},
  onConnect: (connection) => {},
}));
