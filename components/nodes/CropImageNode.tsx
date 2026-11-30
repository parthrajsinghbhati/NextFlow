/* eslint-disable @next/next/no-img-element -- Canvas media uses bounded CDN URLs and native aspect ratios; avoid proxying through the web process. */
import { Handle, Position, NodeProps, useEdges } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Crop, Play, Loader2, CheckCircle, AlertCircle } from 'lucide-react';

export function CropImageNode({ id, data }: NodeProps) {
  const updateNodeData = useWorkflowStore(s => s.updateNodeData);
  const removeNode = useWorkflowStore(s => s.removeNode);
  const runWorkflow = useWorkflowStore(s => s.runWorkflow);
  const edges = useEdges();

  const executionState = data.executionState as string;
  const isPending = executionState === 'pending';
  const isRunning = executionState === 'running';
  const isSuccess = executionState === 'success';
  const isError   = executionState === 'error';
  const error     = data.error as string;
  const outputUrl = data.output as string;

  const isConnected = (handleId: string) => edges.some(e => e.target === id && e.targetHandle === handleId);

  const xPercent      = (data.x_percent      as number) ?? 0;
  const yPercent      = (data.y_percent      as number) ?? 0;
  const widthPercent  = (data.width_percent  as number) ?? 100;
  const heightPercent = (data.height_percent as number) ?? 100;

  const glowClass = isRunning ? 'node-running' : isSuccess ? 'node-success' : isError ? 'node-error' : isPending ? 'node-pending' : '';
  const borderColor =
    isError   ? 'rgba(239, 68, 68, 0.5)' :
    isSuccess ? 'rgba(16, 185, 129, 0.5)' :
    isRunning ? 'rgba(245, 158, 11, 0.7)' :
    isPending ? 'rgba(245, 158, 11, 0.3)' :
                'rgba(255, 255, 255, 0.1)';

  const fields = [
    { id: 'x_percent',      label: 'X %',  val: xPercent,      top: '25%' },
    { id: 'y_percent',      label: 'Y %',  val: yPercent,      top: '45%' },
    { id: 'width_percent',  label: 'W %',  val: widthPercent,  top: '65%' },
    { id: 'height_percent', label: 'H %',  val: heightPercent, top: '85%' },
  ];

  return (
    <div
      className={`nf-node-card ${glowClass}`}
      style={{ minWidth: '250px', padding: '14px', border: `1px solid ${borderColor}`, position: 'relative' }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <div style={{ width: '26px', height: '26px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}>
            <Crop style={{ width: 13, height: 13, color: '#ffffff' }} />
          </div>
          <span className="nf-node-label" style={{ color: '#ffffff' }}>Crop Image</span>
          {isSuccess && <CheckCircle style={{ width: 12, height: 12, color: '#10b981' }} />}
          {isError   && <AlertCircle style={{ width: 12, height: 12, color: '#ef4444' }} />}
        </div>
        <button onClick={() => removeNode(id)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.3)', padding: '3px', borderRadius: '5px', display: 'flex' }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = '#f87171'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.3)'; }}
        >
          <X style={{ width: 13, height: 13 }} />
        </button>
      </div>

      {/* Handles + Fields */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ position: 'relative', height: '155px', marginTop: '4px' }}>
          {/* Image input handle */}
          <Handle type="target" position={Position.Left} id="image_url" className="nf-handle" style={{ top: '8%', left: -6 }} />
          <span style={{ position: 'absolute', left: 10, top: 'calc(8% - 8px)', fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.05em' }}>Image</span>

          {fields.map((field) => {
            const connected = isConnected(field.id);
            return (
              <div key={field.id}>
                <Handle type="target" position={Position.Left} id={field.id} className="nf-handle" style={{ top: field.top, left: -6 }} />
                <div style={{ position: 'absolute', left: 10, top: `calc(${field.top} - 10px)`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '116px' }}>
                  <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.05em' }}>{field.label}</span>
                  <input
                    type="number" min="0" max="100"
                    value={field.val}
                    disabled={connected}
                    onChange={(e) => updateNodeData(id, { [field.id]: Number(e.target.value) })}
                    className={connected ? '' : 'nf-input'}
                    style={{
                      width: '44px',
                      textAlign: 'right',
                      fontSize: '11px',
                      padding: '2px 6px',
                      ...(connected ? {
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(255,255,255,0.06)',
                        borderRadius: '6px',
                        color: 'rgba(255,255,255,0.2)',
                        cursor: 'not-allowed',
                        outline: 'none',
                      } : {}),
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Run button */}
        <button
          onClick={() => runWorkflow('single', id)}
          disabled={isRunning}
          className={isRunning ? '' : 'nf-btn-primary'}
          style={{
            width: '100%', padding: '8px', fontSize: '12px', fontWeight: 600, borderRadius: '8px', border: 'none',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px',
            cursor: isRunning ? 'not-allowed' : 'pointer',
            ...(isRunning ? { background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.35)' } : {}),
          }}
        >
          {isRunning ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 1s linear infinite' }} /> : <Play style={{ width: 13, height: 13 }} />}
          {isRunning ? 'Running…' : 'Crop'}
        </button>

        {/* Error */}
        {error && !isRunning && (
          <div style={{ padding: '9px 11px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '8px', fontSize: '11px', color: '#f87171', wordBreak: 'break-word' }}>
            {error}
          </div>
        )}

        {/* Output */}
        {outputUrl && outputUrl !== '[base64 image]' && !isRunning && (
          <div style={{ position: 'relative' }}>
            <img src={outputUrl} alt="Cropped" style={{ width: '100%', height: 'auto', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }} />
            <a
              href={outputUrl} download={`crop-${id}.jpg`}
              style={{ position: 'absolute', bottom: 6, right: 6, background: 'rgba(0,0,0,0.8)', color: 'white', padding: '4px 10px', borderRadius: '6px', fontSize: '10px', textDecoration: 'none', border: '1px solid rgba(255,255,255,0.15)', fontWeight: 600 }}
            >
              Download
            </a>
          </div>
        )}
      </div>

      <Handle type="source" position={Position.Right} id="output" className="nf-handle" style={{ right: -6, top: '50%' }} />
    </div>
  );
}
