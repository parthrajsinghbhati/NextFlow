import { Handle, Position, NodeProps, useEdges } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Crop, Play, Loader2 } from 'lucide-react';

export function CropImageNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode, runWorkflow } = useWorkflowStore();
  const edges = useEdges();
  
  const isRunning = data.executionState === 'running';
  const error = data.error as string;
  const outputUrl = data.output as string;

  // Check connections
  const isConnected = (handleId: string) => edges.some(e => e.target === id && e.targetHandle === handleId);

  const xPercent = data.x_percent ?? 0;
  const yPercent = data.y_percent ?? 0;
  const widthPercent = data.width_percent ?? 100;
  const heightPercent = data.height_percent ?? 100;

  return (
    <div className={`w-72 bg-[#1a1a1a] border ${isRunning ? 'border-[#7c3aed] node-running' : 'border-[#2a2a2a]'} rounded-lg shadow-xl overflow-hidden relative`}>
      <div className="bg-[#222] p-2 flex justify-between items-center border-b border-[#2a2a2a]">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-300 uppercase tracking-wider">
          <Crop className="w-3 h-3 text-[#7c3aed]" />
          Crop Image
        </div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>
      
      <div className="p-3 flex flex-col gap-3">
        <div className="flex flex-col gap-3 relative">
          
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span className="ml-2">Image URL *</span>
          </div>
          <Handle type="target" position={Position.Left} id="image_url" className="w-3 h-3 bg-[#eab308] border-2 border-[#1a1a1a]" style={{ top: '15px' }} />

          {[
            { id: 'x_percent', label: 'X %', val: xPercent },
            { id: 'y_percent', label: 'Y %', val: yPercent },
            { id: 'width_percent', label: 'Width %', val: widthPercent },
            { id: 'height_percent', label: 'Height %', val: heightPercent }
          ].map((field, idx) => {
            const connected = isConnected(field.id);
            return (
              <div key={field.id} className="flex items-center justify-between text-xs text-gray-400 relative">
                <span className="ml-2 w-16">{field.label}</span>
                <input 
                  type="number" 
                  min="0" max="100"
                  value={field.val}
                  disabled={connected}
                  onChange={(e) => updateNodeData(id, { [field.id]: Number(e.target.value) })}
                  className={`w-16 bg-[#111] border border-[#333] rounded p-1 text-right focus:outline-none focus:border-[#7c3aed] ${connected ? 'opacity-50 cursor-not-allowed' : ''}`}
                />
                <Handle 
                  type="target" 
                  position={Position.Left} 
                  id={field.id} 
                  className="w-3 h-3 bg-[#3b82f6] border-2 border-[#1a1a1a]" 
                  style={{ top: '50%' }} 
                />
              </div>
            );
          })}
        </div>

        <button 
          onClick={() => runWorkflow('single', id)}
          disabled={isRunning}
          className={`mt-2 flex items-center justify-center gap-2 w-full py-2 rounded text-sm font-medium transition-colors ${isRunning ? 'bg-[#333] text-gray-500' : 'bg-[#7c3aed] hover:bg-[#6d28d9] text-white'}`}
        >
          {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isRunning ? 'Running...' : 'Crop'}
        </button>

        {error && (
          <div className="mt-2 p-2 bg-red-950/50 border border-red-900 rounded text-xs text-red-400">
            {error}
          </div>
        )}

        {outputUrl && !isRunning && (
          <div className="mt-2">
            <img src={outputUrl} alt="Cropped" className="w-full rounded border border-[#333]" />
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
