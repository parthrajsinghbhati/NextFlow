/* eslint-disable @next/next/no-img-element -- Canvas media uses bounded CDN URLs and native aspect ratios; avoid proxying through the web process. */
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
  const updateNodeData = useWorkflowStore(s => s.updateNodeData);
  const removeNode = useWorkflowStore(s => s.removeNode);
  const runWorkflow = useWorkflowStore(s => s.runWorkflow);
  const outputRef = useRef<HTMLDivElement>(null);

  const model          = (data.model as string) || 'llama-3.1-8b-instant';
  const isImageGen     = model === IMAGE_GEN_MODEL;
  const executionState = data.executionState as string;
  const isPending = executionState === 'pending';
  const isRunning  = executionState === 'running';
  const isSuccess  = executionState === 'success';
  const isError    = executionState === 'error';
  const error      = data.error  as string;
  const output     = data.output as string;
  const isImageOutput = typeof output === 'string' && (output.startsWith('data:image/') || (isImageGen && output.startsWith('https://')));

  const imgW = (data.img_width  as number) || 512;
  const imgH = (data.img_height as number) || 512;
  const currentSize = `${imgW} × ${imgH}`;

  useEffect(() => {
    const el = outputRef.current;
    if (!el) return;
    const stop = (e: WheelEvent) => e.stopImmediatePropagation();
    el.addEventListener('wheel', stop, { passive: true });
    return () => el.removeEventListener('wheel', stop);
  }, [output]);

  const handleDownload = () => {
    if (!output) return;
    const a = document.createElement('a');
    a.href = output;
    a.download = `generated-${Date.now()}.jpg`;
    a.click();
  };

  // Determine glow class
  const glowClass = isRunning ? 'node-running' : isSuccess ? 'node-success' : isError ? 'node-error' : isPending ? 'node-pending' : '';

  const borderColor =
    isError   ? 'rgba(239, 68, 68, 0.5)' :
    isSuccess ? 'rgba(16, 185, 129, 0.5)' :
    isRunning ? 'rgba(245, 158, 11, 0.7)' :
    isPending ? 'rgba(245, 158, 11, 0.3)' :
                'rgba(255, 255, 255, 0.1)';

  const iconColor = isImageGen ? '#f59e0b' : '#ffffff';

  return (
    <div
      className={`nf-node-card ${glowClass}`}
      style={{
        minWidth: '270px',
        padding: '14px',
        border: `1px solid ${borderColor}`,
        position: 'relative',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div
            style={{
              width: '26px', height: '26px', borderRadius: '8px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: isImageGen ? 'rgba(245,158,11,0.12)' : 'rgba(255,255,255,0.08)',
              border: `1px solid ${isImageGen ? 'rgba(245,158,11,0.2)' : 'rgba(255,255,255,0.12)'}`,
            }}
          >
            {isImageGen
              ? <Sparkles style={{ width: 13, height: 13, color: '#f59e0b' }} />
              : <Brain    style={{ width: 13, height: 13, color: '#ffffff' }} />
            }
          </div>

          <span className="nf-node-label" style={{ color: iconColor }}>
            {isImageGen ? 'Image Gen' : 'LLM'}
          </span>

          {isSuccess && <CheckCircle style={{ width: 12, height: 12, color: '#10b981' }} />}
          {isError   && <AlertCircle style={{ width: 12, height: 12, color: '#ef4444' }} />}
        </div>

        <button
          aria-label="Delete node"
          onClick={() => removeNode(id)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'rgba(255,255,255,0.3)', padding: '3px', borderRadius: '5px',
            display: 'flex', alignItems: 'center', transition: 'color 0.15s ease',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = '#f87171'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.3)'; }}
        >
          <X style={{ width: 13, height: 13 }} />
        </button>
      </div>

      {/* Model dropdown */}
      <select
        value={model}
        onChange={(e) => updateNodeData(id, { model: e.target.value, output: undefined, error: undefined })}
        aria-label="Node setting" className="nf-select"
        style={{ marginBottom: '8px' }}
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

      {/* Size picker (image gen only) */}
      {isImageGen && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.35)', whiteSpace: 'nowrap' }}>Size</span>
          <select
            value={currentSize}
            onChange={(e) => {
              const opt = SIZE_OPTIONS.find(o => o.label === e.target.value);
              if (opt) updateNodeData(id, { img_width: opt.w, img_height: opt.h });
            }}
            aria-label="Node setting" className="nf-select"
            style={{ flex: 1, fontSize: '11px', padding: '4px 8px' }}
          >
            {SIZE_OPTIONS.map(o => <option key={o.label} value={o.label}>{o.label}</option>)}
          </select>
        </div>
      )}

      {/* Handles + Labels */}
      <div style={{ position: 'relative', height: isImageGen ? '48px' : '88px', marginBottom: '4px' }}>
        {!isImageGen && (
          <>
            <Handle
              type="target" position={Position.Left} id="system_prompt"
              className="nf-handle"
              style={{ top: '18%', left: -6 }}
            />
            <span style={{ position: 'absolute', left: 10, top: 'calc(18% - 9px)', fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.05em' }}>
              System
            </span>
          </>
        )}

        <Handle
          type="target" position={Position.Left} id="user_message"
          className="nf-handle"
          style={{ top: isImageGen ? '35%' : '50%', left: -6 }}
        />
        <span style={{ position: 'absolute', left: 10, top: isImageGen ? 'calc(35% - 9px)' : 'calc(50% - 9px)', fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.05em' }}>
          {isImageGen ? 'Prompt' : 'Message'}
        </span>

        {!isImageGen && (
          <>
            <Handle
              type="target" position={Position.Left} id="images"
              className="nf-handle"
              style={{ top: '82%', left: -6 }}
            />
            <div style={{ position: 'absolute', left: 10, top: 'calc(82% - 9px)' }}>
              <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.05em' }}>Images</span>
            </div>
          </>
        )}
      </div>

      {/* Run button */}
      <button
        onClick={() => runWorkflow('single', id)}
        disabled={isRunning}
        className={isRunning ? '' : 'nf-btn-primary'}
        style={{
          width: '100%',
          padding: '8px 14px',
          fontSize: '12px',
          fontWeight: 600,
          borderRadius: '8px',
          border: 'none',
          cursor: isRunning ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '7px',
          ...(isRunning ? {
            background: 'rgba(255,255,255,0.06)',
            color: 'rgba(255,255,255,0.35)',
          } : {}),
        }}
      >
        {isRunning
          ? <><Loader2 style={{ width: 13, height: 13, animation: 'spin 1s linear infinite' }} />{isImageGen ? 'Generating…' : 'Running…'}</>
          : isImageGen
            ? <><Sparkles style={{ width: 13, height: 13 }} /> Generate Image</>
            : <><Play    style={{ width: 13, height: 13 }} /> Run</>
        }
      </button>

      {/* Error */}
      {error && !isRunning && (
        <div
          style={{
            marginTop: '10px', padding: '9px 11px',
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            borderRadius: '8px', fontSize: '11px',
            color: '#f87171', wordBreak: 'break-word', lineHeight: 1.5,
          }}
        >
          {error}
        </div>
      )}

      {/* Output */}
      {output && !isRunning && (
        <div style={{ marginTop: '10px' }}>
          {isImageOutput ? (
            <div style={{ position: 'relative' }}>
              <div style={{ fontSize: '10px', color: '#34d399', marginBottom: '6px', fontWeight: 600 }}>
                ✓ Image generated
              </div>
              <img
                src={output}
                alt="Generated"
                style={{ width: '100%', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', display: 'block' }}
              />
              <button
                onClick={handleDownload}
                title="Download"
                style={{
                  position: 'absolute', top: 28, right: 8,
                  background: 'rgba(0,0,0,0.75)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '7px', padding: '5px',
                  cursor: 'pointer', display: 'flex', alignItems: 'center',
                  transition: 'background 0.15s ease',
                }}
              >
                <Download style={{ width: 13, height: 13, color: 'white' }} />
              </button>
            </div>
          ) : (
            <div
              ref={outputRef}
              style={{
                padding: '9px 11px',
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '8px', fontSize: '12px',
                color: '#ccc3d8',
                maxHeight: '240px', overflowY: 'auto',
                whiteSpace: 'pre-wrap', lineHeight: 1.65,
                cursor: 'text',
                fontFamily: 'inherit',
              }}
            >
              {output}
            </div>
          )}
        </div>
      )}

      {/* Output handle */}
      <Handle
        type="source" position={Position.Right} id="output"
        className="nf-handle"
        style={{ right: -6, top: '50%' }}
      />
    </div>
  );
}
