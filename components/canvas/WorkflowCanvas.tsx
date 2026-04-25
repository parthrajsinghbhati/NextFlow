"use client";

import { useCallback, useRef } from "react";
import { 
  ReactFlow, 
  MiniMap, 
  Background, 
  BackgroundVariant,
  Panel,
  useReactFlow,
  ReactFlowProvider,
  SelectionMode,
  MarkerType,
  Connection,
  Edge
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useWorkflowStore } from "@/store/workflowStore";
import { TextNode } from "../nodes/TextNode";
import { UploadImageNode } from "../nodes/UploadImageNode";
import { UploadVideoNode } from "../nodes/UploadVideoNode";
import { LLMNode } from "../nodes/LLMNode";
import { CropImageNode } from "../nodes/CropImageNode";
import { ExtractFrameNode } from "../nodes/ExtractFrameNode";
import { Play, Undo, Redo, Maximize, Download, Upload, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

const nodeTypes = {
  text: TextNode,
  uploadImage: UploadImageNode,
  uploadVideo: UploadVideoNode,
  llm: LLMNode,
  cropImage: CropImageNode,
  extractFrame: ExtractFrameNode,
};

const defaultEdgeOptions = {
  style: { 
    stroke: '#ca8a04',
    strokeWidth: 2,
  },
  type: 'smoothstep',
  markerEnd: {
    type: MarkerType.ArrowClosed,
    color: '#ca8a04',
  },
};

const deleteKeyCode = ['Backspace', 'Delete'];
const multiSelectionKeyCode = ['Shift', 'Meta', 'Control'];

interface WorkflowCanvasProps {
  workflowName?: string;
}

function CanvasContent({ workflowName = "Workflow" }: WorkflowCanvasProps) {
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
    runWorkflow,
    setNodesAndEdges
  } = useWorkflowStore();
  
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, fitView } = useReactFlow();

  const onConnect = useCallback((params: Connection) => {
    const sourceNode = nodes.find(n => n.id === params.source);
    if (!sourceNode) return;
    
    const sourceType = sourceNode.type;
    const targetHandle = params.targetHandle;

    let isValid = false;

    // Validation rules
    if (sourceType === 'uploadVideo') {
      isValid = targetHandle === 'video_url';
    } else if (['uploadImage', 'cropImage', 'extractFrame'].includes(sourceType || '')) {
      isValid = ['image_url', 'images'].includes(targetHandle || '');
    } else if (['text', 'llm'].includes(sourceType || '')) {
      isValid = ['system_prompt', 'user_message', 'timestamp', 'x_percent', 'y_percent', 'width_percent', 'height_percent'].includes(targetHandle || '');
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

  const exportJson = () => {
    const data = { nodes, edges, name: workflowName };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workflowName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Workflow exported');
  };

  const importJson = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const content = e.target?.result as string;
          const data = JSON.parse(content);
          if (data.nodes && data.edges) {
            setNodesAndEdges(data.nodes, data.edges);
            toast.success('Workflow imported');
          }
        } catch (err) {
          console.error("Failed to parse JSON", err);
          toast.error('Failed to import workflow');
        }
      };
      reader.readAsText(file);
    }
  };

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
        nodeTypes={nodeTypes}
        colorMode="dark"
        selectionMode={SelectionMode.Partial}
        deleteKeyCode={deleteKeyCode}
        multiSelectionKeyCode={multiSelectionKeyCode}
        defaultEdgeOptions={defaultEdgeOptions}
        fitView
      >
        <Background variant={BackgroundVariant.Dots} gap={12} size={1} color="#333" />
        <MiniMap 
          nodeColor="#1a1a1a" 
          maskColor="#0a0a0a" 
          className="bg-[#111111] border border-[#2a2a2a] rounded-lg"
        />
        
        <Panel position="top-center" className="bg-[#1a1a1a] border border-[#2a2a2a] p-2 rounded-lg flex gap-2 shadow-lg z-10">
          <button onClick={undo} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Undo">
            <Undo className="w-4 h-4" />
          </button>
          <button onClick={redo} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Redo">
            <Redo className="w-4 h-4" />
          </button>
          <div className="w-px h-6 bg-[#333] self-center mx-1" />
          <button onClick={() => fitView()} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Fit View">
            <Maximize className="w-4 h-4" />
          </button>
          <div className="w-px h-6 bg-[#333] self-center mx-1" />
          <button onClick={exportJson} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Export JSON">
            <Download className="w-4 h-4" />
          </button>
          <label className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors cursor-pointer" title="Import JSON">
            <Upload className="w-4 h-4" />
            <input type="file" accept=".json" className="hidden" onChange={importJson} />
          </label>
        </Panel>
      </ReactFlow>
    </div>
  );
}

export function WorkflowCanvas({ workflowName }: WorkflowCanvasProps) {
  return <CanvasContent workflowName={workflowName} />;
}
