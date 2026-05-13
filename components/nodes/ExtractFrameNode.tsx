'use client';
import { useState } from 'react';
import { Handle, Position, NodeProps, useEdges } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Frame, Play, Loader2, CheckCircle, AlertCircle, Clock } from 'lucide-react';

/** Convert "MM:SS" or "HH:MM:SS" string to total seconds */
function timeToSeconds(t: string): number {
  const parts = t.split(':').map(Number);
  if (parts.length === 2) return (parts[0] || 0) * 60 + (parts[1] || 0);
  if (parts.length === 3) return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
  return parseFloat(t) || 0;
}

/** Convert total seconds to "MM:SS" */
function secondsToTime(s: number): string {
  const total = Math.max(0, Math.floor(s));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function ExtractFrameNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode, runWorkflow } = useWorkflowStore();
  const edges = useEdges();

  const executionState = data.executionState as string;
  const isUpstreamOfRunning = useWorkflowStore(s => 
    s.edges.some(e => e.source === id && s.nodes.find(n => n.id === e.target)?.data?.executionState === 'running')
  );
  const isRunning = executionState === 'running' || isUpstreamOfRunning;
  const isSuccess = executionState === 'success';
  const isError   = executionState === 'error';
  const error     = data.error as string;
  const outputUrl = data.output as string;

  const isConnected = (handleId: string) =>
    edges.some(e => e.target === id && e.targetHandle === handleId);

  // Display value — stored as seconds internally, shown as MM:SS
  const storedSeconds: number = typeof data.timestamp === 'number'
    ? data.timestamp
    : timeToSeconds(String(data.timestamp ?? '0'));

  const [display, setDisplay] = useState(() => secondsToTime(storedSeconds));
  const [focused, setFocused] = useState(false);

  const handleTimeChange = (raw: string) => {
    setDisplay(raw);
    // Accept both "MM:SS" and plain seconds while typing
    const secs = timeToSeconds(raw);
    updateNodeData(id, { timestamp: secs });
  };

  const handleBlur = () => {
    setFocused(false);
    // Normalise display to MM:SS on blur
    const secs = timeToSeconds(display);
    updateNodeData(id, { timestamp: secs });
    setDisplay(secondsToTime(secs));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Allow only digits and colon
    if (!/[\d:]/.test(e.key) && !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) {
      e.preventDefault();
    }
    // Auto-insert colon after 2 digits
    const val = (e.currentTarget.value + '').replace(/:/g, '');
    if (e.key !== 'Backspace' && val.length === 2 && !display.includes(':')) {
      setDisplay(display + ':');
    }
  };

  return (
    <div
      className={isRunning ? 'node-running' : ''}
      style={{
        background: '#1a1a1a',
        border: isError ? '1px solid #7f1d1d' : isSuccess ? '1px solid #166534' : '1px solid #2a2a2a',
        borderRadius: '12px',
        width: '260px',
        padding: '12px',
        color: 'white',
        fontFamily: 'inherit',
        position: 'relative',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          <Frame style={{ width: 14, height: 14, color: '#ca8a04' }} />
          Extract Frame
          {isSuccess && <CheckCircle style={{ width: 12, height: 12, color: '#22c55e' }} />}
          {isError   && <AlertCircle style={{ width: 12, height: 12, color: '#ef4444' }} />}
        </div>
        <button onClick={() => removeNode(id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', padding: 2 }}>
          <X style={{ width: 12, height: 12 }} />
        </button>
      </div>

      {/* Input handles */}
      <div style={{ position: 'relative', height: '64px', marginBottom: '4px' }}>

        {/* Video handle */}
        <Handle type="target" position={Position.Left} id="video_url"
          style={{ top: '22%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
        <span style={{ position: 'absolute', left: 4, top: 'calc(22% - 8px)', fontSize: 10, color: '#6b7280' }}>Video</span>

        {/* Timestamp handle + time input */}
        <Handle type="target" position={Position.Left} id="timestamp"
          style={{ top: '72%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />

        <div style={{ position: 'absolute', left: 4, top: 'calc(72% - 13px)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: 10, color: '#6b7280', whiteSpace: 'nowrap' }}>Timestamp</span>

          {/* Time input — MM:SS format */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '4px',
            background: isConnected('timestamp') ? '#111' : focused ? '#242424' : '#141414',
            border: `1px solid ${focused ? '#ca8a04' : '#2a2a2a'}`,
            borderRadius: '6px', padding: '3px 6px',
            opacity: isConnected('timestamp') ? 0.5 : 1,
            transition: 'border-color 0.15s',
          }}>
            <Clock style={{ width: 10, height: 10, color: '#6b7280', flexShrink: 0 }} />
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
                background: 'transparent',
                border: 'none',
                color: isConnected('timestamp') ? '#555' : 'white',
                fontSize: '12px',
                fontFamily: 'monospace',
                width: '48px',
                outline: 'none',
                letterSpacing: '1px',
                cursor: isConnected('timestamp') ? 'not-allowed' : 'text',
              }}
            />
          </div>
        </div>
      </div>

      {/* Helper text */}
      {!isConnected('timestamp') && (
        <div style={{ fontSize: '10px', color: '#4b5563', marginBottom: '8px', paddingLeft: '4px' }}>
          Format: MM:SS (e.g. 00:10 = 10 sec, 01:30 = 90 sec)
        </div>
      )}

      {/* Extract button */}
      <button
        onClick={() => runWorkflow('single', id)}
        disabled={isRunning}
        style={{
          background: isRunning ? '#333' : '#7c3aed',
          color: isRunning ? '#888' : 'white',
          borderRadius: '6px', padding: '7px 12px',
          fontSize: '12px', fontWeight: 600,
          width: '100%',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
          cursor: isRunning ? 'not-allowed' : 'pointer',
          border: 'none', transition: 'background 0.15s',
        }}
      >
        {isRunning ? <Loader2 style={{ width: 14, height: 14, animation: 'spin 1s linear infinite' }} /> : <Play style={{ width: 14, height: 14 }} />}
        {isRunning ? 'Extracting…' : 'Extract'}
      </button>

      {error && !isRunning && (
        <div style={{ marginTop: '8px', padding: '8px', background: 'rgba(127,29,29,0.4)', border: '1px solid #7f1d1d', borderRadius: '6px', fontSize: '11px', color: '#f87171', wordBreak: 'break-word' }}>
          {error}
        </div>
      )}

      {outputUrl && outputUrl !== '[base64 image]' && !isRunning && (
        <div style={{ marginTop: '8px', position: 'relative' }}>
          <div style={{ fontSize: '10px', color: '#22c55e', marginBottom: '4px' }}>✓ Frame extracted</div>
          <img src={outputUrl} alt="Extracted frame" style={{ width: '100%', borderRadius: '6px', border: '1px solid #333' }} />
          <a 
            href={outputUrl} 
            download={`frame-${id}.jpg`}
            style={{ position: 'absolute', bottom: 6, right: 6, background: 'rgba(0,0,0,0.8)', color: 'white', padding: '4px 8px', borderRadius: '4px', fontSize: '10px', textDecoration: 'none', border: '1px solid #333', cursor: 'pointer' }}
          >
            Download
          </a>
        </div>
      )}

      <Handle type="source" position={Position.Right} id="output"
        style={{ background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', right: -6 }} />
    </div>
  );
}
