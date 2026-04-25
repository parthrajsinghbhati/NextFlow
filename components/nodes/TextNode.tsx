import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, CheckCircle, AlertCircle } from 'lucide-react';

export function TextNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode } = useWorkflowStore();
  const text = (data.text as string) || '';
  const executionState = data.executionState as string;
  const isRunning = executionState === 'running';
  const isSuccess = executionState === 'success';
  const isError = executionState === 'error';

  return (
    <div 
      className={isRunning ? 'node-running' : ''}
      style={{
        background: '#1a1a1a',
        border: isError ? '1px solid #7f1d1d' : isSuccess ? '1px solid #166534' : '1px solid #2a2a2a',
        borderRadius: '12px',
        minWidth: '240px',
        padding: '12px',
        color: 'white',
        fontFamily: 'inherit',
        position: 'relative'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Text
          {isSuccess && <CheckCircle style={{ width: 12, height: 12, color: '#22c55e' }} />}
          {isError && <AlertCircle style={{ width: 12, height: 12, color: '#ef4444' }} />}
        </div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>

      <textarea
        className="nodrag"
        style={{
          background: '#111111',
          border: '1px solid #2a2a2a',
          borderRadius: '6px',
          color: 'white',
          fontSize: '13px',
          padding: '6px 8px',
          width: '100%',
          resize: 'none',
          outline: 'none',
        }}
        rows={3}
        placeholder="Enter text..."
        value={text}
        onChange={(e) => updateNodeData(id, { text: e.target.value })}
        onWheel={(e) => e.stopPropagation()}
      />

      <Handle 
        type="target" 
        position={Position.Left}
        id="input"
        style={{ 
          background: '#ca8a04',
          width: 12, 
          height: 12, 
          border: '2px solid #1a1a1a',
          left: -6
        }} 
      />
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
