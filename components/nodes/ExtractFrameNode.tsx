import { Handle, Position, NodeProps, useEdges } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Frame, Play, Loader2 } from 'lucide-react';

export function ExtractFrameNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode, runWorkflow } = useWorkflowStore();
  const edges = useEdges();
  
  const isRunning = data.executionState === 'running';
  const error = data.error as string;
  const outputUrl = data.output as string;

  const isConnected = (handleId: string) => edges.some(e => e.target === id && e.targetHandle === handleId);

  const timestamp = data.timestamp ?? '0';

  return (
    <div className={`w-72 bg-[#1a1a1a] border ${isRunning ? 'border-[#7c3aed] node-running' : 'border-[#2a2a2a]'} rounded-lg shadow-xl overflow-hidden relative`}>
      <div className="bg-[#222] p-2 flex justify-between items-center border-b border-[#2a2a2a]">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-300 uppercase tracking-wider">
          <Frame className="w-3 h-3 text-[#7c3aed]" />
          Extract Frame
        </div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>
      
      <div className="p-3 flex flex-col gap-3">
        <div className="flex flex-col gap-3 relative">
          
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span className="ml-2">Video URL *</span>
          </div>
          <Handle type="target" position={Position.Left} id="video_url" className="w-3 h-3 bg-[#ec4899] border-2 border-[#1a1a1a]" style={{ top: '15px' }} />

          <div className="flex items-center justify-between text-xs text-gray-400 relative">
            <span className="ml-2">Time/Percent</span>
            <input 
              type="text" 
              value={timestamp}
              disabled={isConnected('timestamp')}
              onChange={(e) => updateNodeData(id, { timestamp: e.target.value })}
              className={`w-20 bg-[#111] border border-[#333] rounded p-1 text-right focus:outline-none focus:border-[#7c3aed] ${isConnected('timestamp') ? 'opacity-50 cursor-not-allowed' : ''}`}
            />
            <Handle 
              type="target" 
              position={Position.Left} 
              id="timestamp" 
              className="w-3 h-3 bg-[#3b82f6] border-2 border-[#1a1a1a]" 
              style={{ top: '50%' }} 
            />
          </div>
        </div>

        <button 
          onClick={() => runWorkflow('single', id)}
          disabled={isRunning}
          className={`mt-2 flex items-center justify-center gap-2 w-full py-2 rounded text-sm font-medium transition-colors ${isRunning ? 'bg-[#333] text-gray-500' : 'bg-[#7c3aed] hover:bg-[#6d28d9] text-white'}`}
        >
          {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isRunning ? 'Running...' : 'Extract'}
        </button>

        {error && (
          <div className="mt-2 p-2 bg-red-950/50 border border-red-900 rounded text-xs text-red-400">
            {error}
          </div>
        )}

        {outputUrl && !isRunning && (
          <div className="mt-2">
            <img src={outputUrl} alt="Extracted frame" className="w-full rounded border border-[#333]" />
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="output"
        className="w-3 h-3 bg-[#eab308] border-2 border-[#1a1a1a]"
      />
    </div>
  );
}
