import { Handle, Position } from "@xyflow/react";

export function ExtractFrameNode() {
  return (
    <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-4 min-w-[150px] shadow-lg">
      <Handle type="target" position={Position.Left} className="bg-[#7c3aed] w-3 h-3" />
      <div className="text-sm text-gray-300 font-medium text-center">Extract Frame</div>
      <Handle type="source" position={Position.Right} className="bg-[#7c3aed] w-3 h-3" />
    </div>
  );
}
