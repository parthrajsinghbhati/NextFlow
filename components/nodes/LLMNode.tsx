'use client';
import { useEffect, useRef } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Brain, Play, Loader2, CheckCircle, AlertCircle, Sparkles, Download } from 'lucide-react';

const IMAGE_GEN_MODEL = 'pollinations-flux';

const SIZE_OPTIONS = [
  { label: '512 × 512',   w: 512,  h: 512  },
  { label: '768 × 512',   w: 768,  h: 512  },
  { label: '512 × 768',   w: 512,  h: 768  },
  { label: '1024 × 576',  w: 1024, h: 576  },
  { label: '1024 × 1024', w: 1024, h: 1024 },
];

export function LLMNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode, runWorkflow } = useWorkflowStore();
  const outputRef = useRef<HTMLDivElement>(null);

  const model         = (data.model as string) || 'llama-3.1-8b-instant';
  const isImageGen    = model === IMAGE_GEN_MODEL;
  const executionState = data.executionState as string;
  const isUpstreamOfRunning = useWorkflowStore(s => 
    s.edges.some(e => e.source === id && s.nodes.find(n => n.id === e.target)?.data?.executionState === 'running')
  );
  const isRunning = executionState === 'running' || isUpstreamOfRunning;
  const isSuccess     = executionState === 'success';
  const isError       = executionState === 'error';
  const error         = data.error  as string;
  const output        = data.output as string;
  const isImageOutput = typeof output === 'string' && output.startsWith('data:image/');

  const imgW = (data.img_width  as number) || 512;
  const imgH = (data.img_height as number) || 512;
  const currentSize = `${imgW} × ${imgH}`;

  // ── Native wheel listener — prevents canvas pan when scrolling output ──
  useEffect(() => {
    const el = outputRef.current;
    if (!el) return;
    const stop = (e: WheelEvent) => e.stopImmediatePropagation();
    el.addEventListener('wheel', stop, { passive: true });
    return () => el.removeEventListener('wheel', stop);
  }, [output]); // re-bind when output changes (element may re-render)

  const handleDownload = () => {
    if (!output) return;
    const a = document.createElement('a');
    a.href = output;
    a.download = `generated-${Date.now()}.jpg`;
    a.click();
  };

  return (
    <div
      className={isRunning ? 'node-running' : ''}
      style={{
        background: '#1a1a1a',
        border: isError   ? '1px solid #7f1d1d'
              : isSuccess ? '1px solid #166534'
              : '1px solid #2a2a2a',
        borderRadius: '12px',
        minWidth: '260px',
        padding: '12px',
        color: 'white',
        fontFamily: 'inherit',
        position: 'relative',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {isImageGen
            ? <Sparkles style={{ width: 14, height: 14, color: '#ca8a04' }} />
            : <Brain    style={{ width: 14, height: 14, color: '#ca8a04' }} />}
          {isImageGen ? 'Image Gen' : 'LLM'}
          {isSuccess && <CheckCircle style={{ width: 12, height: 12, color: '#22c55e' }} />}
          {isError   && <AlertCircle style={{ width: 12, height: 12, color: '#ef4444' }} />}
        </div>
        <button onClick={() => removeNode(id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', padding: 2 }}>
          <X style={{ width: 12, height: 12 }} />
        </button>
      </div>

      {/* Model selector */}
      <select
        value={model}
        onChange={(e) => updateNodeData(id, { model: e.target.value, output: undefined, error: undefined })}
        style={{
          background: '#111111', border: '1px solid #2a2a2a', borderRadius: '6px',
          color: 'white', fontSize: '12px', padding: '5px 8px',
          width: '100%', outline: 'none', marginBottom: '8px',
        }}
      >
        <optgroup label="Fast (Text)">
          <option value="llama-3.1-8b-instant">Llama 3.1 8B — Fast</option>
          <option value="llama3-8b-8192">Llama 3 8B</option>
        </optgroup>
        <optgroup label="Smart (Text)">
          <option value="llama-3.3-70b-versatile">Llama 3.3 70B — Best</option>
          <option value="llama3-70b-8192">Llama 3 70B</option>
          <option value="gemma2-9b-it">Gemma 2 9B</option>
        </optgroup>
        <optgroup label="Vision (Image + Text)">
          <option value="meta-llama/llama-4-scout-17b-16e-instruct">Llama 4 Scout 17B</option>
        </optgroup>
        <optgroup label="Image Generation">
          <option value={IMAGE_GEN_MODEL}>FLUX</option>
        </optgroup>
      </select>

      {/* Size selector — image gen only */}
      {isImageGen && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
          <span style={{ fontSize: '10px', color: '#6b7280', whiteSpace: 'nowrap' }}>Size</span>
          <select
            value={currentSize}
            onChange={(e) => {
              const opt = SIZE_OPTIONS.find(o => o.label === e.target.value);
              if (opt) updateNodeData(id, { img_width: opt.w, img_height: opt.h });
            }}
            style={{ flex: 1, background: '#111', border: '1px solid #2a2a2a', borderRadius: '5px', color: 'white', fontSize: '11px', padding: '3px 5px', outline: 'none' }}
          >
            {SIZE_OPTIONS.map(o => <option key={o.label} value={o.label}>{o.label}</option>)}
          </select>
        </div>
      )}

      {/* Input handles */}
      <div style={{ position: 'relative', height: isImageGen ? '48px' : '80px', marginTop: '4px' }}>
        {!isImageGen && (
          <>
            <Handle type="target" position={Position.Left} id="system_prompt"
              style={{ top: '20%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
            <span style={{ position: 'absolute', left: 4, top: 'calc(20% - 8px)', fontSize: 10, color: '#6b7280' }}>System</span>
          </>
        )}

        <Handle type="target" position={Position.Left} id="user_message"
          style={{ top: isImageGen ? '35%' : '50%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
        <span style={{ position: 'absolute', left: 4, top: isImageGen ? 'calc(35% - 8px)' : 'calc(50% - 8px)', fontSize: 10, color: '#6b7280' }}>
          {isImageGen ? 'Prompt' : 'Message'}
        </span>

        {!isImageGen && (
          <>
            <Handle type="target" position={Position.Left} id="images"
              style={{ top: '80%', background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -18 }} />
            <div style={{ position: 'absolute', left: 4, top: 'calc(80% - 8px)' }}>
              <span style={{ fontSize: 10, color: '#6b7280' }}>Images</span>
              <div style={{ fontSize: 9, color: '#4b5563', marginTop: 1 }}>Tip: Video → Extract Frame → here</div>
            </div>
          </>
        )}
      </div>

      {/* Run / Generate button */}
      <button
        onClick={() => runWorkflow('single', id)}
        disabled={isRunning}
        style={{
          background: isRunning ? '#333' : isImageGen ? 'linear-gradient(135deg,#7c3aed,#4f46e5)' : '#7c3aed',
          color: isRunning ? '#888' : 'white',
          borderRadius: '6px', padding: '7px 12px',
          fontSize: '12px', fontWeight: 600,
          width: '100%',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
          cursor: isRunning ? 'not-allowed' : 'pointer',
          border: 'none', transition: 'opacity 0.15s',
        }}
      >
        {isRunning
          ? <><Loader2 style={{ width: 14, height: 14, animation: 'spin 1s linear infinite' }} />{isImageGen ? 'Generating…' : 'Running…'}</>
          : isImageGen
            ? <><Sparkles style={{ width: 14, height: 14 }} /> Generate Image</>
            : <><Play    style={{ width: 14, height: 14 }} /> Run</>
        }
      </button>

      {/* Error */}
      {error && !isRunning && (
        <div style={{ marginTop: '8px', padding: '8px', background: 'rgba(127,29,29,0.4)', border: '1px solid #7f1d1d', borderRadius: '6px', fontSize: '11px', color: '#f87171', wordBreak: 'break-word' }}>
          {error}
        </div>
      )}

      {/* Output */}
      {output && !isRunning && (
        <div style={{ marginTop: '8px' }}>
          {isImageOutput ? (
            <div style={{ position: 'relative' }}>
              <div style={{ fontSize: '10px', color: '#22c55e', marginBottom: '4px' }}>✓ Image generated</div>
              <img src={output} alt="Generated" style={{ width: '100%', borderRadius: '6px', border: '1px solid #333', display: 'block' }} />
              <button onClick={handleDownload} title="Download"
                style={{ position: 'absolute', top: 24, right: 6, background: 'rgba(0,0,0,0.7)', border: '1px solid #444', borderRadius: '5px', padding: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                <Download style={{ width: 12, height: 12, color: 'white' }} />
              </button>
            </div>
          ) : (
            <div
              ref={outputRef}
              style={{ padding: '8px', background: '#111', border: '1px solid #333', borderRadius: '6px', fontSize: '12px', color: '#d1d5db', maxHeight: '240px', overflowY: 'auto', whiteSpace: 'pre-wrap', lineHeight: 1.6, cursor: 'text' }}
            >
              {output}
            </div>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Right} id="output"
        style={{ background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', right: -6 }} />
    </div>
  );
}
