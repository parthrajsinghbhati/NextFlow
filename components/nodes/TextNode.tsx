import { useEffect, useRef } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, CheckCircle, AlertCircle, Type } from 'lucide-react';

export function TextNode({ id, data }: NodeProps) {
  const updateNodeData = useWorkflowStore(s => s.updateNodeData);
  const removeNode = useWorkflowStore(s => s.removeNode);
  const text = (data.text as string) || '';
  const executionState = data.executionState as string;
  const isPending = executionState === 'pending';
  const isRunning = executionState === 'running';
  const isSuccess = executionState === 'success';
  const isError   = executionState === 'error';

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      const canScroll =
        (e.deltaY < 0 && el.scrollTop > 0) ||
        (e.deltaY > 0 && el.scrollTop < el.scrollHeight - el.clientHeight);
      if (canScroll) e.stopImmediatePropagation();
    };
    el.addEventListener('wheel', handler, { passive: true });
    return () => el.removeEventListener('wheel', handler);
  }, []);

  const glowClass = isRunning ? 'node-running' : isSuccess ? 'node-success' : isError ? 'node-error' : isPending ? 'node-pending' : '';
  const borderColor =
    isError   ? 'rgba(239, 68, 68, 0.5)' :
    isSuccess ? 'rgba(16, 185, 129, 0.5)' :
    isRunning ? 'rgba(245, 158, 11, 0.7)' :
    isPending ? 'rgba(245, 158, 11, 0.3)' :
                'rgba(255, 255, 255, 0.1)';

  return (
    <div
      className={`nf-node-card ${glowClass}`}
      style={{ minWidth: '240px', maxWidth: '320px', padding: '14px', border: `1px solid ${borderColor}`, position: 'relative' }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <div
            style={{
              width: '26px', height: '26px', borderRadius: '8px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'rgba(255,255,255, 0.08)',
              border: '1px solid rgba(255,255,255, 0.12)',
            }}
          >
            <Type style={{ width: 12, height: 12, color: '#ffffff' }} />
          </div>
          <span className="nf-node-label" style={{ color: '#ffffff' }}>Text</span>
          {isSuccess && <CheckCircle style={{ width: 12, height: 12, color: '#10b981' }} />}
          {isError   && <AlertCircle style={{ width: 12, height: 12, color: '#ef4444' }} />}
        </div>
        <button
          aria-label="Delete node"
          onClick={() => removeNode(id)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.3)', padding: '3px', borderRadius: '5px', display: 'flex', alignItems: 'center' }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = '#f87171'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.3)'; }}
        >
          <X style={{ width: 13, height: 13 }} />
        </button>
      </div>

      <textarea
        ref={textareaRef}
        className="nodrag nowheel nf-textarea"
        style={{ width: '100%', minHeight: '72px', maxHeight: '200px', overflowY: 'auto', fontSize: '13px' }}
        placeholder="Enter text..."
        value={text}
        onChange={(e) => updateNodeData(id, { text: e.target.value })}
      />

      <div style={{ textAlign: 'right', fontSize: '10px', color: 'rgba(255,255,255,0.2)', marginTop: '4px', letterSpacing: '0.04em' }}>
        {text.length} chars
      </div>

      <Handle type="target" position={Position.Left} id="input"
        className="nf-handle" style={{ left: -6, top: '50%' }} />
      <Handle type="source" position={Position.Right} id="output"
        className="nf-handle" style={{ right: -6, top: '50%' }} />
    </div>
  );
}
