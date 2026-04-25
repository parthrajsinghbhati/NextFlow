"use client";

import { useEffect, useState } from "react";
import { LeftSidebar } from "@/components/sidebar/LeftSidebar";
import { RightSidebar } from "@/components/sidebar/RightSidebar";
import { WorkflowCanvas } from "@/components/canvas/WorkflowCanvas";
import { ReactFlowProvider } from "@xyflow/react";
import { useWorkflowStore } from "@/store/workflowStore";
import { Loader2, ArrowLeft, Play, Save } from "lucide-react";
import { useRouter, useParams } from "next/navigation";
import toast from "react-hot-toast";

const sampleNodes = [
  { id: 'upload-image-1', type: 'uploadImage', position: { x: 100, y: 100 }, data: { executionState: 'idle' } },
  { id: 'crop-1', type: 'cropImage', position: { x: 450, y: 100 }, data: { executionState: 'idle' } },
  { id: 'text-system', type: 'text', position: { x: 100, y: 320 }, data: { executionState: 'idle', text: 'You are a professional marketing copywriter. Generate a compelling one-paragraph product description.' } },
  { id: 'text-product', type: 'text', position: { x: 100, y: 500 }, data: { executionState: 'idle', text: 'Product: Wireless Bluetooth Headphones. Features: Noise cancellation, 30-hour battery, foldable design.' } },
  { id: 'llm-1', type: 'llm', position: { x: 800, y: 200 }, data: { executionState: 'idle' } },
  { id: 'upload-video-1', type: 'uploadVideo', position: { x: 100, y: 700 }, data: { executionState: 'idle' } },
  { id: 'extract-1', type: 'extractFrame', position: { x: 450, y: 700 }, data: { executionState: 'idle', timestamp: '50%' } },
  { id: 'text-social', type: 'text', position: { x: 800, y: 650 }, data: { executionState: 'idle', text: 'You are a social media manager. Create a tweet-length marketing post.' } },
  { id: 'llm-2', type: 'llm', position: { x: 1200, y: 450 }, data: { executionState: 'idle' } },
];

const sampleEdges = [
  { id: 'e1', source: 'upload-image-1', target: 'crop-1', sourceHandle: 'output', targetHandle: 'image_url', animated: true, style: { stroke: '#ca8a04', strokeWidth: 2 } },
  { id: 'e2', source: 'crop-1', target: 'llm-1', sourceHandle: 'output', targetHandle: 'images', animated: true, style: { stroke: '#ca8a04', strokeWidth: 2 } },
  { id: 'e3', source: 'text-system', target: 'llm-1', sourceHandle: 'output', targetHandle: 'system_prompt', animated: true, style: { stroke: '#ca8a04', strokeWidth: 2 } },
  { id: 'e4', source: 'text-product', target: 'llm-1', sourceHandle: 'output', targetHandle: 'user_message', animated: true, style: { stroke: '#ca8a04', strokeWidth: 2 } },
  { id: 'e5', source: 'upload-video-1', target: 'extract-1', sourceHandle: 'output', targetHandle: 'video_url', animated: true, style: { stroke: '#ca8a04', strokeWidth: 2 } },
  { id: 'e6', source: 'extract-1', target: 'llm-2', sourceHandle: 'output', targetHandle: 'images', animated: true, style: { stroke: '#ca8a04', strokeWidth: 2 } },
  { id: 'e7', source: 'llm-1', target: 'llm-2', sourceHandle: 'output', targetHandle: 'user_message', animated: true, style: { stroke: '#ca8a04', strokeWidth: 2 } },
  { id: 'e8', source: 'text-social', target: 'llm-2', sourceHandle: 'output', targetHandle: 'system_prompt', animated: true, style: { stroke: '#ca8a04', strokeWidth: 2 } },
  { id: 'e9', source: 'crop-1', target: 'llm-2', sourceHandle: 'output', targetHandle: 'images', animated: true, style: { stroke: '#ca8a04', strokeWidth: 2 } },
];

export default function WorkflowPage() {
  const { setNodesAndEdges, nodes, edges } = useWorkflowStore();
  const [loading, setLoading] = useState(true);
  const [workflowName, setWorkflowName] = useState("Untitled Workflow");
  const [isEditingName, setIsEditingName] = useState(false);
  const router = useRouter();
  const params = useParams();
  const workflowId = params.id as string;

  useEffect(() => {
    const initData = async () => {
      try {
        if (workflowId === 'new') {
          setNodesAndEdges(sampleNodes, sampleEdges);
          setLoading(false);
          return;
        }

        const res = await fetch(`/api/workflows/${workflowId}`);
        if (res.ok) {
          const data = await res.json();
          setWorkflowName(data.name || "Untitled Workflow");
          if (data.nodes && data.nodes.length > 0) {
            setNodesAndEdges(data.nodes, data.edges || []);
          } else {
            // New workflow from dashboard starts empty or with sample, let's start empty if not "new"
            setNodesAndEdges([], []);
          }
        } else {
          toast.error("Failed to load workflow");
          router.push("/");
        }
      } catch (err) {
        console.error(err);
        toast.error("An error occurred");
        router.push("/");
      } finally {
        setLoading(false);
      }
    };
    
    initData();
  }, [workflowId]);

  const handleSave = async () => {
    if (workflowId === 'new') return;
    try {
      const res = await fetch(`/api/workflows/${workflowId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: workflowName, nodes, edges }),
      });
      if (res.ok) {
        toast.success("Workflow saved");
      } else {
        toast.error("Failed to save workflow");
      }
    } catch (err) {
      toast.error("An error occurred while saving");
    }
  };

  const handleRun = async () => {
    if (workflowId === 'new') {
      toast.error("Save workflow before running");
      return;
    }
    toast.success("Workflow started!");
    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflowId, nodes, edges }),
      });
      if (!res.ok) {
        toast.error("Failed to start run");
      }
    } catch (err) {
      toast.error("An error occurred starting run");
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#0a0a0a] text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#ca8a04]" />
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <div className="flex flex-col h-screen w-full bg-[#0a0a0a] text-gray-400 overflow-hidden">
        {/* Top Navbar */}
        <div className="flex items-center justify-between px-4 h-14 bg-[#111111] border-b border-[#2a2a2a]">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => router.push("/")}
              className="text-gray-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            {isEditingName ? (
              <input
                type="text"
                value={workflowName}
                onChange={(e) => setWorkflowName(e.target.value)}
                onBlur={() => setIsEditingName(false)}
                onKeyDown={(e) => e.key === 'Enter' && setIsEditingName(false)}
                className="bg-[#1a1a1a] text-white font-semibold text-sm border border-[#2a2a2a] rounded px-2 py-1 outline-none"
                autoFocus
              />
            ) : (
              <h2 
                className="text-white font-semibold cursor-pointer hover:bg-[#1a1a1a] px-2 py-1 rounded transition-colors"
                onClick={() => setIsEditingName(true)}
              >
                {workflowName}
              </h2>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={handleSave}
              className="flex items-center gap-2 bg-[#1a1a1a] hover:bg-[#2a2a2a] text-white px-3 py-1.5 rounded-md text-sm font-medium transition-colors border border-[#2a2a2a]"
            >
              <Save className="w-4 h-4" /> Save
            </button>
            <button 
              onClick={handleRun}
              className="flex items-center gap-2 bg-[#ca8a04] hover:bg-[#a16207] text-white px-4 py-1.5 rounded-md text-sm font-medium transition-colors"
            >
              <Play className="w-4 h-4" /> Run
            </button>
          </div>
        </div>

        {/* Canvas Area */}
        <div className="flex flex-1 overflow-hidden relative">
          <LeftSidebar />
          <WorkflowCanvas workflowName={workflowName} />
          <RightSidebar />
        </div>
      </div>
    </ReactFlowProvider>
  );
}
