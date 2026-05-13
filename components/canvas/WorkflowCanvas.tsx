"use client";

import { useCallback, useRef } from "react";
import { 
  ReactFlow, 
  MiniMap, 
  Background, 
  BackgroundVariant,
  Panel,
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
    stroke: '#ca8a04',
    strokeWidth: 1.5,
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
    nodes, 
    edges, 
    onNodesChange, 
    onEdgesChange, 
    onConnect: storeOnConnect,
    addNode,
    removeNode,
    setSelectedNodes,
    undo,
    redo,
    setNodesAndEdges,
    previewRunId,
    setPreviewRun,
    applyPreview
  } = useWorkflowStore();


  
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, fitView } = useReactFlow();

  const onConnect = useCallback((params: Connection) => {
    const sourceNode = nodes.find(n => n.id === params.source);
    if (!sourceNode) return;
    
    const sourceType = sourceNode.type;
    const targetHandle = params.targetHandle;

    let isValid = false;


    if (sourceType === 'uploadVideo') {
      isValid = targetHandle === 'video_url';
    } else if (['uploadImage', 'cropImage', 'extractFrame'].includes(sourceType || '')) {
      isValid = ['image_url', 'images'].includes(targetHandle || '');
    } else if (['text', 'llm'].includes(sourceType || '')) {
      isValid = ['system_prompt', 'user_message', 'timestamp', 'x_percent', 'y_percent', 'width_percent', 'height_percent', 'prompt'].includes(targetHandle || '');
    }

    if (!isValid) {
      toast.error("Incompatible connection");
      return;
    }

    storeOnConnect(params);
  }, [nodes, storeOnConnect]);

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();

      const type = event.dataTransfer.getData('application/reactflow');
      if (typeof type === 'undefined' || !type) {
        return;
      }

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      addNode(type, position);
    },
    [screenToFlowPosition, addNode],
  );

  const onNodesDelete = useCallback(
    (deleted: any[]) => {
      deleted.forEach((node) => removeNode(node.id));
    },
    [removeNode]
  );

  const handleSelectionChange = useCallback(
    (params: any) => {
      setSelectedNodes(params.nodes.map((n: any) => n.id));
    },
    [setSelectedNodes]
  );



  return (
    <div className="flex-1 h-full w-full bg-[#0a0a0a]" ref={reactFlowWrapper}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodesDelete={onNodesDelete}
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
      >
        <Background variant={BackgroundVariant.Dots} gap={12} size={1} color="#333" />
        <MiniMap 
          nodeColor="#1a1a1a" 
          maskColor="#0a0a0a" 
          className="bg-[#111111] border border-[#2a2a2a] rounded-lg"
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
