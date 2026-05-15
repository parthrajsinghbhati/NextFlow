'use client';
import { useRef, useState } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Image as ImageIcon, Upload, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

export function UploadImageNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode } = useWorkflowStore();
  const imageUrl = (data.image_url as string) || '';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);

  const executionState = data.executionState as string;
  const isPending = executionState === 'pending';
  const isRunning = executionState === 'running';
  const isSuccess = executionState === 'success';
  const isError   = executionState === 'error';

  const uploadToCloudinary = async (file: File) => {
    if (!file.type.startsWith('image/')) { setUploadError('Please select an image file'); return; }
    const cloudName    = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
    if (!cloudName || !uploadPreset) { setUploadError('Cloudinary config missing in .env'); return; }
    setUploading(true); setUploadError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', uploadPreset);
      formData.append('folder', 'nextflow');
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/upload`, { method: 'POST', body: formData });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error?.message || 'Upload failed'); }
      const result = await res.json();
      updateNodeData(id, { image_url: result.secure_url });
    } catch (err: any) {
      setUploadError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (file) uploadToCloudinary(file);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); const file = e.dataTransfer.files?.[0]; if (file) uploadToCloudinary(file);
  };

  const nodeWidth = 260;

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
      style={{ width: `${nodeWidth}px`, padding: '14px', border: `1px solid ${borderColor}`, position: 'relative', transition: 'width 0.25s ease' }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <div style={{ width: '26px', height: '26px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}>
            <ImageIcon style={{ width: 13, height: 13, color: '#ffffff' }} />
          </div>
          <span className="nf-node-label" style={{ color: '#ffffff' }}>Upload Image</span>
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

      {!imageUrl ? (
        <div
          className="nf-upload-area nodrag"
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          onClick={() => !uploading && fileInputRef.current?.click()}
          style={{ height: '110px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: uploading ? 'wait' : 'pointer' }}
        >
          {uploading
            ? <Loader2 style={{ width: 22, height: 22, color: '#ffffff', animation: 'spin 1s linear infinite' }} />
            : <Upload style={{ width: 20, height: 20, color: 'rgba(255,255,255,0.25)' }} />
          }
          <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)', textAlign: 'center' }}>
            {uploading ? 'Uploading to Cloudinary…' : 'Click or drop image'}
          </span>
          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" style={{ display: 'none' }} onChange={handleFileChange} />
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          <img
            src={imageUrl}
            alt="Uploaded"
            onLoad={(e) => { const el = e.currentTarget; setImgDims({ w: el.naturalWidth, h: el.naturalHeight }); }}
            style={{ width: '100%', height: 'auto', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)', display: 'block', background: 'rgba(255,255,255,0.03)' }}
          />
          <div style={{ marginTop: '6px', fontSize: '10px', color: '#34d399', textAlign: 'center', fontWeight: 600 }}>
            ✓ Cloudinary Stored {imgDims ? `(${imgDims.w}×${imgDims.h})` : ''}
          </div>
          <button
            onClick={() => { updateNodeData(id, { image_url: '' }); setImgDims(null); }}
            style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(239,68,68,0.8)', border: 'none', borderRadius: '6px', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' }}
          >
            <X style={{ width: 10, height: 10, color: 'white' }} />
          </button>
        </div>
      )}

      {uploadError && (
        <div style={{ marginTop: '8px', fontSize: '11px', color: '#f87171', padding: '6px 8px', background: 'rgba(239,68,68,0.08)', borderRadius: '6px', border: '1px solid rgba(239,68,68,0.2)' }}>
          {uploadError}
        </div>
      )}

      <Handle type="target" position={Position.Left} id="input" className="nf-handle" style={{ left: -6, top: '50%' }} />
      <Handle type="source" position={Position.Right} id="output" className="nf-handle" style={{ right: -6, top: '50%' }} />
    </div>
  );
}
