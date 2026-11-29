"use client";

import { useCallback, useRef } from "react";
import { 
  ReactFlow, 
  MiniMap, 
  Background, 
  BackgroundVariant,
  useReactFlow,
  SelectionMode,
  Connection,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useWorkflowStore } from "@/store/workflowStore";
import { TextNode } from "../nodes/TextNode";
import { UploadImageNode } from "../nodes/UploadImageNode";
import { UploadVideoNode } from "../nodes/UploadVideoNode";
import { LLMNode } from "../nodes/LLMNode";
import { CropImageNode } from "../nodes/CropImageNode";
import { ExtractFrameNode } from "../nodes/ExtractFrameNode";
import { PulsatingEdge } from "./PulsatingEdge";
import { TopControlsPanel } from "./TopControlsPanel";
import { PreviewPanel } from "./PreviewPanel";
import toast from "react-hot-toast";
import { canConnect, type GraphNode } from "@/lib/workflow/graph";

const nodeTypes = {
  text: TextNode,
  uploadImage: UploadImageNode,
  uploadVideo: UploadVideoNode,
  llm: LLMNode,
  cropImage: CropImageNode,
  extractFrame: ExtractFrameNode,
};

const edgeTypes = {
  default: PulsatingEdge,
  smoothstep: PulsatingEdge,
  step: PulsatingEdge,
  straight: PulsatingEdge,
};

const defaultEdgeOptions = {
  style: {
    stroke: '#f59e0b',
    strokeWidth: 1.8,
    filter: 'drop-shadow(0 0 4px rgba(245, 158, 11, 0.4))',
  },
  type: 'default',
};

const deleteKeyCode = ['Backspace', 'Delete'];
const multiSelectionKeyCode = ['Shift', 'Meta', 'Control'];

interface WorkflowCanvasProps {
  workflowName?: string;
  isRunning?: boolean;
}

function CanvasContent({ workflowName = "Workflow", isRunning = false }: WorkflowCanvasProps) {
  const { 
    nodes, edges, onNodesChange, onEdgesChange,
    onConnect: storeOnConnect,
    addNode, removeNode, setSelectedNodes,
    undo, redo, setNodesAndEdges,
    previewRunId, previewGraph, setPreviewRun, applyPreview
  } = useWorkflowStore();

  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition } = useReactFlow();

  const onConnect = useCallback((params: Connection) => {
    const sourceNode = nodes.find(n => n.id === params.source);
    if (!sourceNode) return;
    const targetNode = nodes.find(n => n.id === params.target);
    if (!targetNode || !canConnect(sourceNode as GraphNode, targetNode as GraphNode, params.targetHandle || '')) { toast.error("Incompatible connection"); return; }
    try { storeOnConnect(params); } catch (error) { toast.error(error instanceof Error ? error.message : 'Invalid connection'); }

  }, [nodes, storeOnConnect]);

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    const type = event.dataTransfer.getData('application/reactflow');
    if (!type) return;
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    addNode(type, position);
  }, [screenToFlowPosition, addNode]);

  const onNodesDelete = useCallback((deleted: any[]) => {
    deleted.forEach((node) => removeNode(node.id));
  }, [removeNode]);

  const handleSelectionChange = useCallback((params: any) => {
    setSelectedNodes(params.nodes.map((n: any) => n.id));
  }, [setSelectedNodes]);

  return (
    <div
      className="flex-1 h-full w-full relative"
      ref={reactFlowWrapper}
      style={{ background: 'var(--nf-bg)' }}
    >
      <ReactFlow
        nodes={previewGraph?.nodes ?? nodes}
        edges={previewGraph?.edges ?? edges}
        nodesDraggable={!previewRunId && !isRunning}
        nodesConnectable={!previewRunId && !isRunning}
        elementsSelectable={!previewRunId && !isRunning}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onSelectionChange={handleSelectionChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        colorMode="dark"
        selectionMode={SelectionMode.Partial}
        deleteKeyCode={deleteKeyCode}
        multiSelectionKeyCode={multiSelectionKeyCode}
        defaultEdgeOptions={defaultEdgeOptions}
        fitView={false}
        minZoom={0.1}
        maxZoom={2}
        style={{ background: 'transparent' }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="rgba(255,255,255,0.07)"
        />
        <MiniMap
          nodeColor="rgba(255, 255, 255, 0.15)"
          maskColor="rgba(0, 0, 0, 0.7)"
          style={{
            background: 'rgba(18, 18, 18, 0.85)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '10px',
          }}
        />
        <TopControlsPanel
          workflowName={workflowName}
          nodes={nodes}
          edges={edges}
          undo={undo}
          redo={redo}
          setNodesAndEdges={setNodesAndEdges}
        />
        <PreviewPanel
          previewRunId={previewRunId}
          applyPreview={applyPreview}
          setPreviewRun={setPreviewRun}
        />
      </ReactFlow>
    </div>
  );
}

export function WorkflowCanvas({ workflowName, isRunning }: WorkflowCanvasProps) {
  return <CanvasContent workflowName={workflowName} isRunning={isRunning} />;
}
