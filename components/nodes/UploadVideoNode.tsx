'use client';
import { useRef, useState } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Video as VideoIcon, Upload, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';

const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB — safely under Next.js body limit

/** Upload a single chunk via XHR, returns chunk-upload progress (0–chunkBytes). */
function uploadChunk(
  chunk: ArrayBuffer,
  headers: Record<string, string>,
  onProgress: (loaded: number) => void
): Promise<{ done: boolean; url?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        reject(new Error(xhr.responseText || `Upload error ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error'));
    xhr.send(chunk);
  });
}

export function UploadVideoNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode } = useWorkflowStore();
  const videoUrl = (data.video_url as string) || '';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading]   = useState(false);
  const [progress, setProgress]     = useState(0);   // 0–100
  const [uploadError, setUploadError] = useState('');
  const [fileInfo, setFileInfo]     = useState<{ name: string; sizeMB: string } | null>(null);
  const [videoDims, setVideoDims]   = useState<{ w: number; h: number } | null>(null);

  const executionState = data.executionState as string;
  const isRunning = executionState === 'running';
  const isSuccess = executionState === 'success';
  const isError   = executionState === 'error';

  const uploadFile = async (file: File) => {
    if (!file.type.startsWith('video/')) { setUploadError('Please select a video file'); return; }
    setUploading(true);
    setProgress(0);
    setUploadError('');
    setFileInfo({ name: file.name, sizeMB: (file.size / (1024 * 1024)).toFixed(1) });

    try {
      const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
      const fileId      = uuidv4();
      const ext         = file.name.split('.').pop()?.toLowerCase() || 'mp4';
      let totalLoaded   = 0;
      let resultUrl     = '';

      for (let i = 0; i < totalChunks; i++) {
        const start  = i * CHUNK_SIZE;
        const end    = Math.min(start + CHUNK_SIZE, file.size);
        const chunk  = await file.slice(start, end).arrayBuffer();
        const chunkLoadedAtStart = totalLoaded;

        const result = await uploadChunk(
          chunk,
          {
            'Content-Type': file.type || 'application/octet-stream',
            'X-File-Name':    encodeURIComponent(file.name),
            'X-File-Id':      fileId,
            'X-Chunk-Index':  String(i),
            'X-Chunk-Total':  String(totalChunks),
          },
          (loaded) => {
            const overall = chunkLoadedAtStart + loaded;
            setProgress(Math.min(99, Math.round((overall / file.size) * 100)));
          }
        );

        totalLoaded += end - start;
        if (result.done && result.url) {
          resultUrl = result.url;
        }
      }

      setProgress(100);
      updateNodeData(id, { video_url: resultUrl });
    } catch (err: any) {
      setUploadError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (file) uploadFile(file);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0]; if (file) uploadFile(file);
  };

  const MAX_W = 300;
  const displayW = videoDims ? Math.min(MAX_W, videoDims.w) : MAX_W;
  const displayH = videoDims ? Math.round(displayW * (videoDims.h / videoDims.w)) : 169;
  const nodeWidth = videoUrl ? displayW + 24 : 240;

  return (
    <div
      className={isRunning ? 'node-running' : ''}
      style={{
        background: '#1a1a1a',
        border: isError ? '1px solid #7f1d1d' : isSuccess ? '1px solid #166534' : '1px solid #2a2a2a',
        borderRadius: '12px',
        width: `${nodeWidth}px`,
        padding: '12px',
        color: 'white',
        fontFamily: 'inherit',
        position: 'relative',
        transition: 'width 0.25s ease',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          <VideoIcon style={{ width: 14, height: 14, color: '#ca8a04' }} />
          Upload Video
          {isSuccess && <CheckCircle style={{ width: 12, height: 12, color: '#22c55e' }} />}
          {isError   && <AlertCircle style={{ width: 12, height: 12, color: '#ef4444' }} />}
        </div>
        <button onClick={() => removeNode(id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', padding: 2 }}>
          <X style={{ width: 12, height: 12 }} />
        </button>
      </div>

      {/* Upload progress */}
      {uploading && (
        <div style={{ marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <Loader2 style={{ width: 12, height: 12, color: '#ca8a04', animation: 'spin 1s linear infinite' }} />
            <span style={{ fontSize: '11px', color: '#9ca3af' }}>
              {fileInfo?.name} ({fileInfo?.sizeMB} MB) — {progress}%
            </span>
          </div>
          <div style={{ height: '4px', background: '#2a2a2a', borderRadius: '2px', overflow: 'hidden' }}>
            <div style={{ width: `${progress}%`, height: '100%', background: progress === 100 ? '#22c55e' : '#ca8a04', transition: 'width 0.15s ease, background 0.3s ease' }} />
          </div>
          <div style={{ fontSize: '10px', color: '#4b5563', marginTop: '3px' }}>
            Uploading in chunks — any file size supported
          </div>
        </div>
      )}

      {!videoUrl && !uploading ? (
        <div
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: '2px dashed #3a3a3a', borderRadius: '8px', height: '110px',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', gap: '8px', cursor: 'pointer', background: '#111',
            transition: 'border-color 0.2s',
          }}
          onMouseEnter={e => (e.currentTarget.style.borderColor = '#ca8a04')}
          onMouseLeave={e => (e.currentTarget.style.borderColor = '#3a3a3a')}
        >
          <Upload style={{ width: 22, height: 22, color: '#4b5563' }} />
          <span style={{ fontSize: '11px', color: '#6b7280', textAlign: 'center' }}>Click or drop video</span>
          <span style={{ fontSize: '10px', color: '#4b5563' }}>MP4 · MOV · WebM · any size</span>
          <input ref={fileInputRef} type="file" accept="video/mp4,video/quicktime,video/webm,video/x-m4v"
            style={{ display: 'none' }} onChange={handleFileChange} />
        </div>
      ) : videoUrl && !uploading ? (
        <div style={{ position: 'relative' }}>
          <video
            src={videoUrl}
            controls
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              setVideoDims({ w: el.videoWidth, h: el.videoHeight });
            }}
            style={{
              width: '100%', height: `${displayH}px`, objectFit: 'contain',
              borderRadius: '6px', border: '1px solid #2a2a2a', display: 'block', background: '#000',
            }}
          />
          <div style={{ marginTop: '4px', fontSize: '10px', color: '#22c55e', textAlign: 'center' }}>
            ✓ Uploaded{videoDims ? ` (${videoDims.w}×${videoDims.h})` : ''}
            {fileInfo ? ` · ${fileInfo.sizeMB} MB` : ''}
          </div>
          <button
            onClick={() => { updateNodeData(id, { video_url: '' }); setVideoDims(null); setFileInfo(null); }}
            style={{
              position: 'absolute', top: 6, right: 6,
              background: 'rgba(239,68,68,0.85)', border: 'none', borderRadius: '4px',
              cursor: 'pointer', padding: '3px', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10,
            }}
          >
            <X style={{ width: 10, height: 10, color: 'white' }} />
          </button>
        </div>
      ) : null}

      {uploadError && (
        <div style={{ marginTop: '6px', fontSize: '11px', color: '#f87171', wordBreak: 'break-word' }}>{uploadError}</div>
      )}

      <Handle type="target" position={Position.Left} id="input"
        style={{ background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', left: -6 }} />
      <Handle type="source" position={Position.Right} id="output"
        style={{ background: '#ca8a04', width: 12, height: 12, border: '2px solid #1a1a1a', right: -6 }} />
    </div>
  );
}
