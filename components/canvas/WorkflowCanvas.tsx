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
import { Undo, Redo, Maximize, Download, Upload } from "lucide-react";
import toast from "react-hot-toast";

const nodeTypes = {
  text: TextNode,
  uploadImage: UploadImageNode,
  uploadVideo: UploadVideoNode,
  llm: LLMNode,
  cropImage: CropImageNode,
  extractFrame: ExtractFrameNode,
};

// Thread-style edges: thin bezier, no arrowhead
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

    // Connection validation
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
        onSelectionChange={handleSelectionChange}
        nodeTypes={nodeTypes}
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
        
        <Panel position="top-center" className="bg-[#1a1a1a] border border-[#2a2a2a] p-2 rounded-lg flex gap-2 shadow-lg z-10">
          <button onClick={undo} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Undo">
            <Undo className="w-4 h-4" />
          </button>
          <button onClick={redo} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Redo">
            <Redo className="w-4 h-4" />
          </button>
          <div className="w-px h-6 bg-[#333] self-center mx-1" />
          <button onClick={() => fitView({ padding: 0.1, duration: 400 })} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Fit View">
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

        {previewRunId && (
          <Panel position="top-center" className="mt-14 bg-amber-950/90 border border-amber-900/50 p-3 rounded-lg flex items-center gap-4 shadow-xl z-20 backdrop-blur-sm">
            <span className="text-amber-200 text-sm font-medium">Previewing Historical Run</span>
            <div className="flex gap-2">
              <button 
                onClick={() => applyPreview()}
                className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold rounded transition-colors"
              >
                Restore
              </button>
              <button 
                onClick={() => setPreviewRun(null)}
                className="px-3 py-1 bg-[#1a1a1a] hover:bg-[#2a2a2a] text-gray-300 text-xs font-semibold rounded border border-[#333] transition-colors"
              >
                Cancel
              </button>
            </div>
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}

export function WorkflowCanvas({ workflowName }: WorkflowCanvasProps) {
  return <CanvasContent workflowName={workflowName} />;
}
