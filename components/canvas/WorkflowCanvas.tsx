"use client";

import { ReactFlow, MiniMap, Background, BackgroundVariant } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useWorkflowStore } from "@/store/workflowStore";

export function WorkflowCanvas() {
  const { nodes, edges, onNodesChange, onEdgesChange, onConnect } = useWorkflowStore();

  return (
    <div className="flex-1 h-full w-full bg-[#0a0a0a]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        colorMode="dark"
        fitView
      >
        <Background variant={BackgroundVariant.Dots} gap={12} size={1} color="#333" />
        <MiniMap 
          nodeColor="#1a1a1a" 
          maskColor="#0a0a0a" 
          className="bg-[#111111] border border-[#2a2a2a] rounded-lg"
        />
      </ReactFlow>
    </div>
  );
}
