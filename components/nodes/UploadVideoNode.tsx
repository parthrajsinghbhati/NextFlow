'use client';
import { useRef, useState } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Video as VideoIcon, Upload, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

export function UploadVideoNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode } = useWorkflowStore();
  const videoUrl = (data.video_url as string) || '';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading]   = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [fileInfo, setFileInfo]     = useState<{ name: string; sizeMB: string } | null>(null);
  const [videoDims, setVideoDims]   = useState<{ w: number; h: number } | null>(null);

  const executionState = data.executionState as string;
  const isUpstreamOfRunning = useWorkflowStore(s => 
    s.edges.some(e => e.source === id && s.nodes.find(n => n.id === e.target)?.data?.executionState === 'running')
  );
  const isRunning = executionState === 'running' || isUpstreamOfRunning;
  const isSuccess = executionState === 'success';
  const isError   = executionState === 'error';

  const uploadToCloudinary = async (file: File) => {
    if (!file.type.startsWith('video/')) {
      setUploadError('Please select a video file');
      return;
    }

    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

    if (!cloudName || !uploadPreset) {
      setUploadError('Cloudinary config missing in .env');
      return;
    }

    setUploading(true);
    setUploadError('');
    setFileInfo({ name: file.name, sizeMB: (file.size / (1024 * 1024)).toFixed(1) });

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', uploadPreset);
      formData.append('folder', 'nextflow');
      formData.append('resource_type', 'video');

      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/video/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error?.message || 'Upload failed');
      }

      const result = await res.json();
      updateNodeData(id, { video_url: result.secure_url });
    } catch (err: any) {
      console.error('Cloudinary video upload error:', err);
      setUploadError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadToCloudinary(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) uploadToCloudinary(file);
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

      {uploading && (
        <div style={{ marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <Loader2 style={{ width: 12, height: 12, color: '#ca8a04', animation: 'spin 1s linear infinite' }} />
            <span style={{ fontSize: '11px', color: '#9ca3af' }}>
              Cloudinary Uploading...
            </span>
          </div>
          <div style={{ fontSize: '10px', color: '#4b5563', marginTop: '3px' }}>
            {fileInfo?.name} ({fileInfo?.sizeMB} MB)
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
          <span style={{ fontSize: '10px', color: '#4b5563' }}>Direct to Cloudinary</span>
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
            ✓ Cloudinary Stored{videoDims ? ` (${videoDims.w}×${videoDims.h})` : ''}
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
