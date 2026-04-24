import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Brain, Play, Loader2 } from 'lucide-react';

export function LLMNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode, runWorkflow } = useWorkflowStore();
  
  const model = (data.model as string) || 'gemini-1.5-flash';
  const isRunning = data.executionState === 'running';
  const error = data.error as string;
  const output = data.output as string;

  return (
    <div className={`w-80 bg-[#1a1a1a] border ${isRunning ? 'border-[#7c3aed] node-running' : 'border-[#2a2a2a]'} rounded-lg shadow-xl overflow-hidden relative`}>
      <div className="bg-[#222] p-2 flex justify-between items-center border-b border-[#2a2a2a]">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-300 uppercase tracking-wider">
          <Brain className="w-3 h-3 text-[#7c3aed]" />
          LLM
        </div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>
      
      <div className="p-3 flex flex-col gap-3">
        <select 
          value={model}
          onChange={(e) => updateNodeData(id, { model: e.target.value })}
          className="w-full bg-[#111] text-sm text-gray-300 border border-[#333] rounded p-1.5 focus:outline-none focus:border-[#7c3aed]"
        >
          <option value="gemini-1.5-flash">Gemini 1.5 Flash</option>
          <option value="gemini-1.5-pro">Gemini 1.5 Pro</option>
          <option value="gemini-pro">Gemini Pro</option>
        </select>

        <div className="flex flex-col gap-2 relative mt-2">
          {/* Input Handles */}
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span className="ml-2">System</span>
          </div>
          <Handle type="target" position={Position.Left} id="system_prompt" className="w-3 h-3 bg-[#3b82f6] border-2 border-[#1a1a1a]" style={{ top: '38%' }} />

          <div className="flex items-center justify-between text-xs text-gray-400">
            <span className="ml-2">Message *</span>
          </div>
          <Handle type="target" position={Position.Left} id="user_message" className="w-3 h-3 bg-[#3b82f6] border-2 border-[#1a1a1a]" style={{ top: '65%' }} />

          <div className="flex items-center justify-between text-xs text-gray-400">
            <span className="ml-2">Images</span>
          </div>
          <Handle type="target" position={Position.Left} id="images" className="w-3 h-3 bg-[#eab308] border-2 border-[#1a1a1a]" style={{ top: '92%' }} />
        </div>

        <button 
          onClick={() => runWorkflow('single', id)}
          disabled={isRunning}
          className={`mt-2 flex items-center justify-center gap-2 w-full py-2 rounded text-sm font-medium transition-colors ${isRunning ? 'bg-[#333] text-gray-500' : 'bg-[#7c3aed] hover:bg-[#6d28d9] text-white'}`}
        >
          {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isRunning ? 'Running...' : 'Run'}
        </button>

        {error && (
          <div className="mt-2 p-2 bg-red-950/50 border border-red-900 rounded text-xs text-red-400">
            {error}
          </div>
        )}

        {output && !isRunning && (
          <div className="mt-2 p-2 bg-[#111] border border-[#333] rounded text-xs text-gray-300 max-h-40 overflow-y-auto whitespace-pre-wrap">
            {output}
          </div>
        )}
      </div>

      {/* Output Handle */}
      <Handle
        type="source"
        position={Position.Right}
        id="output"
        className="w-3 h-3 bg-[#7c3aed] border-2 border-[#1a1a1a]"
      />
    </div>
  );
}
