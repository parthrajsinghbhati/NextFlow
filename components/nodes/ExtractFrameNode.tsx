/* eslint-disable @next/next/no-img-element -- Canvas media uses bounded CDN URLs and native aspect ratios; avoid proxying through the web process. */
'use client';
import { useState, useEffect } from 'react';
import { Handle, Position, NodeProps, useEdges } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Frame, Play, Loader2, CheckCircle, AlertCircle, Clock } from 'lucide-react';

function timeToSeconds(t: string): number {
  const parts = t.split(':').map(Number);
  if (parts.length === 2) return (parts[0] || 0) * 60 + (parts[1] || 0);
  if (parts.length === 3) return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
  return parseFloat(t) || 0;
}

function secondsToTime(s: number): string {
  const total = Math.max(0, Math.floor(s));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function ExtractFrameNode({ id, data }: NodeProps) {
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

  const isConnected = (handleId: string) =>
    edges.some(e => e.target === id && e.targetHandle === handleId);

  const storedSeconds: number = typeof data.timestamp === 'number'
    ? data.timestamp
    : timeToSeconds(String(data.timestamp ?? '0'));

  const [display, setDisplay] = useState(() => secondsToTime(storedSeconds));
  const [focused, setFocused] = useState(false);

  useEffect(() => { if (!focused) setDisplay(secondsToTime(storedSeconds)); }, [storedSeconds, focused]);
  const handleTimeChange = (raw: string) => {
    setDisplay(raw);
    updateNodeData(id, { timestamp: timeToSeconds(raw) });
  };
  const handleBlur = () => {
    setFocused(false);
    const secs = timeToSeconds(display);
    updateNodeData(id, { timestamp: secs });
    setDisplay(secondsToTime(secs));
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!/[\d:]/.test(e.key) && !e.metaKey && !e.ctrlKey && !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Home', 'End', 'Enter', 'Escape'].includes(e.key)) {
      e.preventDefault();
    }
    const val = (e.currentTarget.value + '').replace(/:/g, '');
    if (e.key !== 'Backspace' && val.length === 2 && !display.includes(':')) {
      setDisplay(display + ':');
    }
  };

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
      style={{ width: '265px', padding: '14px', border: `1px solid ${borderColor}`, position: 'relative' }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <div style={{ width: '26px', height: '26px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}>
            <Frame style={{ width: 13, height: 13, color: '#ffffff' }} />
          </div>
          <span className="nf-node-label" style={{ color: '#ffffff' }}>Extract Frame</span>
          {isSuccess && <CheckCircle style={{ width: 12, height: 12, color: '#10b981' }} />}
          {isError   && <AlertCircle style={{ width: 12, height: 12, color: '#ef4444' }} />}
        </div>
        <button onClick={() => removeNode(id)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.3)', padding: '3px', borderRadius: '5px', display: 'flex' }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = '#ffffff'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.3)'; }}
        >
          <X style={{ width: 13, height: 13 }} />
        </button>
      </div>

      {/* Handles */}
      <div style={{ position: 'relative', height: '68px', marginBottom: '4px' }}>
        <Handle type="target" position={Position.Left} id="video_url" className="nf-handle" style={{ top: '22%', left: -6 }} />
        <span style={{ position: 'absolute', left: 10, top: 'calc(22% - 8px)', fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.05em' }}>Video</span>

        <Handle type="target" position={Position.Left} id="timestamp" className="nf-handle" style={{ top: '75%', left: -6 }} />
        <div style={{ position: 'absolute', left: 10, top: 'calc(75% - 14px)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', whiteSpace: 'nowrap', letterSpacing: '0.05em' }}>Timestamp</span>
          <div
            style={{
              display: 'flex', alignItems: 'center', gap: '5px',
              background: isConnected('timestamp') ? 'rgba(255,255,255,0.03)' : (focused ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)'),
              border: `1px solid ${focused && !isConnected('timestamp') ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.08)'}`,
              borderRadius: '7px', padding: '3px 8px',
              boxShadow: focused && !isConnected('timestamp') ? '0 0 0 3px rgba(255,255,255,0.05)' : 'none',
              opacity: isConnected('timestamp') ? 0.5 : 1,
              transition: 'border-color 0.15s, box-shadow 0.15s',
            }}
          >
            <Clock style={{ width: 10, height: 10, color: 'rgba(255,255,255,0.3)', flexShrink: 0 }} />
            <input
              type="text"
              value={display}
              placeholder="MM:SS"
              disabled={isConnected('timestamp')}
              onChange={e => handleTimeChange(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              maxLength={8}
              style={{
                background: 'transparent', border: 'none',
                color: isConnected('timestamp') ? 'rgba(255,255,255,0.2)' : '#e4e1ed',
                fontSize: '12px', fontFamily: 'monospace',
                width: '44px', outline: 'none', letterSpacing: '1px',
                cursor: isConnected('timestamp') ? 'not-allowed' : 'text',
              }}
            />
          </div>
        </div>
      </div>

      {!isConnected('timestamp') && (
        <div style={{ fontSize: '10px', color: 'rgba(255,255,255,0.2)', marginBottom: '10px', paddingLeft: '4px', letterSpacing: '0.03em' }}>
          Format: MM:SS (e.g. 00:10 = 10s, 01:30 = 90s)
        </div>
      )}

      {/* Extract button */}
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
        {isRunning ? 'Extracting…' : 'Extract Frame'}
      </button>

      {error && !isRunning && (
        <div style={{ marginTop: '10px', padding: '9px 11px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '8px', fontSize: '11px', color: '#f87171', wordBreak: 'break-word' }}>
          {error}
        </div>
      )}

      {outputUrl && outputUrl !== '[base64 image]' && !isRunning && (
        <div style={{ marginTop: '10px', position: 'relative' }}>
          <div style={{ fontSize: '10px', color: '#34d399', marginBottom: '6px', fontWeight: 600 }}>✓ Frame extracted</div>
          <img src={outputUrl} alt="Extracted frame" style={{ width: '100%', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }} />
          <a
            href={outputUrl} download={`frame-${id}.jpg`}
            style={{ position: 'absolute', bottom: 6, right: 6, background: 'rgba(0,0,0,0.8)', color: 'white', padding: '4px 10px', borderRadius: '6px', fontSize: '10px', textDecoration: 'none', border: '1px solid rgba(255,255,255,0.15)', fontWeight: 600 }}
          >
            Download
          </a>
        </div>
      )}

      <Handle type="source" position={Position.Right} id="output" className="nf-handle" style={{ right: -6, top: '50%' }} />
    </div>
  );
}
