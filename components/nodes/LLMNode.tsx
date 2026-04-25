import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Brain, Play, Loader2 } from 'lucide-react';

export function LLMNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode, runWorkflow } = useWorkflowStore();
  
  const model = (data.model as string) || 'llama-3.1-8b-instant';
  const isRunning = data.executionState === 'running';
  const error = data.error as string;
  const output = data.output as string;

  return (
    <div style={{
      background: '#1a1a1a',
      border: isRunning ? '1px solid #ca8a04' : '1px solid #2a2a2a',
      borderRadius: '12px',
      minWidth: '240px',
      padding: '12px',
      color: 'white',
      fontFamily: 'inherit',
      position: 'relative'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          <Brain style={{ width: 14, height: 14, color: '#ca8a04' }} />
          LLM
        </div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <select 
          value={model}
          onChange={(e) => updateNodeData(id, { model: e.target.value })}
          style={{
            background: '#111111',
            border: '1px solid #2a2a2a',
            borderRadius: '6px',
            color: 'white',
            fontSize: '13px',
            padding: '6px 8px',
            width: '100%',
            outline: 'none'
          }}
        >
          <option value="llama-3.1-8b-instant">Llama 3.1 8B</option>
          <option value="llama-3.3-70b-versatile">Llama 3.3 70B</option>
          <option value="mixtral-8x7b-32768">Mixtral 8x7B</option>
        </select>

        <div style={{ position: 'relative', height: '80px', marginTop: '8px' }}>
          <Handle type="target" position={Position.Left} id="system_prompt" style={{ top: '25%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
          <span style={{ position: 'absolute', left: 4, top: 'calc(25% - 8px)', fontSize: 10, color: '#6b7280' }}>System</span>
          
          <Handle type="target" position={Position.Left} id="user_message" style={{ top: '50%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
          <span style={{ position: 'absolute', left: 4, top: 'calc(50% - 8px)', fontSize: 10, color: '#6b7280' }}>Message</span>
          
          <Handle type="target" position={Position.Left} id="images" style={{ top: '75%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
          <span style={{ position: 'absolute', left: 4, top: 'calc(75% - 8px)', fontSize: 10, color: '#6b7280' }}>Images</span>
        </div>

        <button 
          onClick={() => runWorkflow('single', id)}
          disabled={isRunning}
          style={{
            background: isRunning ? '#333' : '#7c3aed',
            color: isRunning ? '#888' : 'white',
            borderRadius: '6px',
            padding: '6px 12px',
            fontSize: '12px',
            fontWeight: 600,
            width: '100%',
            marginTop: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            cursor: isRunning ? 'not-allowed' : 'pointer'
          }}
        >
          {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isRunning ? 'Running...' : 'Run'}
        </button>

        {error && (
          <div style={{ marginTop: '8px', padding: '8px', background: 'rgba(127, 29, 29, 0.5)', border: '1px solid rgba(127, 29, 29, 1)', borderRadius: '6px', fontSize: '12px', color: '#f87171' }}>
            {error}
          </div>
        )}

        {output && !isRunning && (
          <div style={{ marginTop: '8px', padding: '8px', background: '#111111', border: '1px solid #333', borderRadius: '6px', fontSize: '12px', color: '#d1d5db', maxHeight: '160px', overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
            {output}
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="output"
        style={{ 
          background: '#ca8a04',
          width: 12, 
          height: 12,
          border: '2px solid #1a1a1a',
          right: -6
        }} 
      />
    </div>
  );
}
