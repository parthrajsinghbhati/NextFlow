import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X } from 'lucide-react';

export function TextNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode } = useWorkflowStore();
  const text = (data.text as string) || '';

  return (
    <div className={`w-64 bg-[#1a1a1a] border ${data.executionState === 'running' ? 'border-[#7c3aed] node-running' : 'border-[#2a2a2a]'} rounded-lg shadow-xl overflow-hidden relative`}>
      <div className="bg-[#222] p-2 flex justify-between items-center border-b border-[#2a2a2a]">
        <div className="text-xs font-semibold text-gray-300 uppercase tracking-wider">Text</div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>
      <div className="p-3">
        <textarea
          className="w-full bg-[#111] text-sm text-gray-300 border border-[#333] rounded p-2 focus:outline-none focus:border-[#7c3aed] resize-none"
          rows={3}
          placeholder="Enter text..."
          value={text}
          onChange={(e) => updateNodeData(id, { text: e.target.value })}
        />
      </div>
      <Handle
        type="source"
        position={Position.Right}
        id="output"
        className="w-3 h-3 bg-[#7c3aed] border-2 border-[#1a1a1a]"
      />
    </div>
  );
}
