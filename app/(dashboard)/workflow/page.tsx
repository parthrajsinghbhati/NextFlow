"use client";

import { useEffect, useState } from "react";
import { LeftSidebar } from "@/components/sidebar/LeftSidebar";
import { RightSidebar } from "@/components/sidebar/RightSidebar";
import { WorkflowCanvas } from "@/components/canvas/WorkflowCanvas";
import { ReactFlowProvider } from "@xyflow/react";
import { useWorkflowStore } from "@/store/workflowStore";
import { Loader2 } from "lucide-react";

const sampleNodes = [
  // Branch A
  { id: 'upload-image-1', type: 'uploadImage', position: { x: 100, y: 100 }, data: { executionState: 'idle' } },
  { id: 'crop-1', type: 'cropImage', position: { x: 450, y: 100 }, data: { executionState: 'idle' } },
  { id: 'text-system', type: 'text', position: { x: 100, y: 320 }, data: { executionState: 'idle', text: 'You are a professional marketing copywriter. Generate a compelling one-paragraph product description.' } },
  { id: 'text-product', type: 'text', position: { x: 100, y: 500 }, data: { executionState: 'idle', text: 'Product: Wireless Bluetooth Headphones. Features: Noise cancellation, 30-hour battery, foldable design.' } },
  { id: 'llm-1', type: 'llm', position: { x: 800, y: 200 }, data: { executionState: 'idle' } },
  // Branch B
  { id: 'upload-video-1', type: 'uploadVideo', position: { x: 100, y: 700 }, data: { executionState: 'idle' } },
  { id: 'extract-1', type: 'extractFrame', position: { x: 450, y: 700 }, data: { executionState: 'idle', timestamp: '50%' } },
  // Convergence
  { id: 'text-social', type: 'text', position: { x: 800, y: 650 }, data: { executionState: 'idle', text: 'You are a social media manager. Create a tweet-length marketing post.' } },
  { id: 'llm-2', type: 'llm', position: { x: 1200, y: 450 }, data: { executionState: 'idle' } },
];

const sampleEdges = [
  { id: 'e1', source: 'upload-image-1', target: 'crop-1', sourceHandle: 'output', targetHandle: 'image_url', animated: true, style: { stroke: '#7c3aed', strokeWidth: 2 } },
  { id: 'e2', source: 'crop-1', target: 'llm-1', sourceHandle: 'output', targetHandle: 'images', animated: true, style: { stroke: '#7c3aed', strokeWidth: 2 } },
  { id: 'e3', source: 'text-system', target: 'llm-1', sourceHandle: 'output', targetHandle: 'system_prompt', animated: true, style: { stroke: '#7c3aed', strokeWidth: 2 } },
  { id: 'e4', source: 'text-product', target: 'llm-1', sourceHandle: 'output', targetHandle: 'user_message', animated: true, style: { stroke: '#7c3aed', strokeWidth: 2 } },
  { id: 'e5', source: 'upload-video-1', target: 'extract-1', sourceHandle: 'output', targetHandle: 'video_url', animated: true, style: { stroke: '#7c3aed', strokeWidth: 2 } },
  { id: 'e6', source: 'extract-1', target: 'llm-2', sourceHandle: 'output', targetHandle: 'images', animated: true, style: { stroke: '#7c3aed', strokeWidth: 2 } },
  { id: 'e7', source: 'llm-1', target: 'llm-2', sourceHandle: 'output', targetHandle: 'user_message', animated: true, style: { stroke: '#7c3aed', strokeWidth: 2 } },
  { id: 'e8', source: 'text-social', target: 'llm-2', sourceHandle: 'output', targetHandle: 'system_prompt', animated: true, style: { stroke: '#7c3aed', strokeWidth: 2 } },
  { id: 'e9', source: 'crop-1', target: 'llm-2', sourceHandle: 'output', targetHandle: 'images', animated: true, style: { stroke: '#7c3aed', strokeWidth: 2 } },
];

export default function WorkflowPage() {
  const { setNodesAndEdges, nodes } = useWorkflowStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initData = async () => {
      try {
        const res = await fetch('/api/workflows');
        if (res.ok) {
          const data = await res.json();
          // For this exercise, we just load sample if no DB workflows
          // Real app would fetch the latest workflow nodes/edges
          if (data.length === 0 && nodes.length === 0) {
            setNodesAndEdges(sampleNodes, sampleEdges);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    
    initData();
  }, []);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#0a0a0a] text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#7c3aed]" />
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <div className="flex h-screen w-full bg-[#0a0a0a] text-gray-400 overflow-hidden">
        <LeftSidebar />
        <WorkflowCanvas />
        <RightSidebar />
      </div>
    </ReactFlowProvider>
  );
}
