import { Handle, Position, NodeProps, useEdges } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Crop, Play, Loader2, CheckCircle, AlertCircle } from 'lucide-react';

export function CropImageNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode, runWorkflow } = useWorkflowStore();
  const edges = useEdges();
  
  const executionState = data.executionState as string;
  const isUpstreamOfRunning = useWorkflowStore(s => 
    s.edges.some(e => e.source === id && s.nodes.find(n => n.id === e.target)?.data?.executionState === 'running')
  );
  const isRunning = executionState === 'running' || isUpstreamOfRunning;
  const isSuccess = executionState === 'success';
  const isError = executionState === 'error';
  const error = data.error as string;
  const outputUrl = data.output as string;

  const isConnected = (handleId: string) => edges.some(e => e.target === id && e.targetHandle === handleId);

  const xPercent = (data.x_percent as number) ?? 0;
  const yPercent = (data.y_percent as number) ?? 0;
  const widthPercent = (data.width_percent as number) ?? 100;
  const heightPercent = (data.height_percent as number) ?? 100;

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
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          <Crop style={{ width: 14, height: 14, color: '#ca8a04' }} />
          Crop Image
          {isSuccess && <CheckCircle style={{ width: 12, height: 12, color: '#22c55e' }} />}
          {isError && <AlertCircle style={{ width: 12, height: 12, color: '#ef4444' }} />}
        </div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ position: 'relative', height: '140px', marginTop: '8px' }}>
          
          <Handle type="target" position={Position.Left} id="image_url" style={{ top: '10%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
          <span style={{ position: 'absolute', left: 4, top: 'calc(10% - 8px)', fontSize: 10, color: '#6b7280' }}>Image</span>

          {[
            { id: 'x_percent', label: 'X %', val: xPercent, top: '30%' },
            { id: 'y_percent', label: 'Y %', val: yPercent, top: '50%' },
            { id: 'width_percent', label: 'W %', val: widthPercent, top: '70%' },
            { id: 'height_percent', label: 'H %', val: heightPercent, top: '90%' }
          ].map((field) => {
            const connected = isConnected(field.id);
            return (
              <div key={field.id}>
                <Handle 
                  type="target" 
                  position={Position.Left} 
                  id={field.id} 
                  style={{ top: field.top, background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} 
                />
                <div style={{ position: 'absolute', left: 4, top: `calc(${field.top} - 10px)`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100px' }}>
                  <span style={{ fontSize: 10, color: '#6b7280' }}>{field.label}</span>
                  <input 
                    type="number" 
                    min="0" max="100"
                    value={field.val}
                    disabled={connected}
                    onChange={(e) => updateNodeData(id, { [field.id]: Number(e.target.value) })}
                    style={{
                      background: connected ? '#111' : '#1a1a1a',
                      border: '1px solid #2a2a2a',
                      borderRadius: '4px',
                      color: connected ? '#666' : 'white',
                      fontSize: '11px',
                      padding: '2px 4px',
                      width: '40px',
                      textAlign: 'right',
                      outline: 'none',
                      cursor: connected ? 'not-allowed' : 'auto'
                    }}
                  />
                </div>
              </div>
            );
          })}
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
            cursor: isRunning ? 'not-allowed' : 'pointer',
            border: 'none',
          }}
        >
          {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isRunning ? 'Running...' : 'Crop'}
        </button>

        {error && !isRunning && (
          <div style={{ marginTop: '8px', padding: '8px', background: 'rgba(127, 29, 29, 0.5)', border: '1px solid rgba(127, 29, 29, 1)', borderRadius: '6px', fontSize: '12px', color: '#f87171', wordBreak: 'break-word' }}>
            {error}
          </div>
        )}

        {outputUrl && outputUrl !== '[base64 image]' && !isRunning && (
          <div style={{ marginTop: '8px', position: 'relative' }}>
            <img src={outputUrl} alt="Cropped" style={{ width: '100%', borderRadius: '6px', border: '1px solid #333' }} />
            <a 
              href={outputUrl} 
              download={`crop-${id}.jpg`}
              style={{ position: 'absolute', bottom: 6, right: 6, background: 'rgba(0,0,0,0.8)', color: 'white', padding: '4px 8px', borderRadius: '4px', fontSize: '10px', textDecoration: 'none', border: '1px solid #333', cursor: 'pointer' }}
            >
              Download
            </a>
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
