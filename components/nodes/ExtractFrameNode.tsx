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
          <Frame style={{ width: 14, height: 14, color: '#ca8a04' }} />
          Extract Frame
        </div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ position: 'relative', height: '60px', marginTop: '8px' }}>
          
          <Handle type="target" position={Position.Left} id="video_url" style={{ top: '25%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
          <span style={{ position: 'absolute', left: 4, top: 'calc(25% - 8px)', fontSize: 10, color: '#6b7280' }}>Video</span>

          <Handle type="target" position={Position.Left} id="timestamp" style={{ top: '75%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
          <div style={{ position: 'absolute', left: 4, top: 'calc(75% - 10px)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '130px' }}>
            <span style={{ fontSize: 10, color: '#6b7280' }}>Timestamp</span>
            <input 
              type="text" 
              value={timestamp}
              disabled={isConnected('timestamp')}
              onChange={(e) => updateNodeData(id, { timestamp: e.target.value })}
              style={{
                background: isConnected('timestamp') ? '#111' : '#1a1a1a',
                border: '1px solid #2a2a2a',
                borderRadius: '4px',
                color: isConnected('timestamp') ? '#666' : 'white',
                fontSize: '11px',
                padding: '2px 4px',
                width: '50px',
                textAlign: 'right',
                outline: 'none',
                cursor: isConnected('timestamp') ? 'not-allowed' : 'auto'
              }}
            />
          </div>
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
          {isRunning ? 'Running...' : 'Extract'}
        </button>

        {error && (
          <div style={{ marginTop: '8px', padding: '8px', background: 'rgba(127, 29, 29, 0.5)', border: '1px solid rgba(127, 29, 29, 1)', borderRadius: '6px', fontSize: '12px', color: '#f87171' }}>
            {error}
          </div>
        )}

        {outputUrl && !isRunning && (
          <div style={{ marginTop: '8px' }}>
            <img src={outputUrl} alt="Extracted frame" style={{ width: '100%', borderRadius: '6px', border: '1px solid #333' }} />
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
