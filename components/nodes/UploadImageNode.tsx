import { useState, useEffect } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Image as ImageIcon } from 'lucide-react';
import Uppy from '@uppy/core';
import Dashboard from '@uppy/react/dashboard';
import Transloadit from '@uppy/transloadit';

import '@uppy/core/css/style.min.css';
import '@uppy/dashboard/css/style.min.css';

export function UploadImageNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode } = useWorkflowStore();
  const imageUrl = (data.image_url as string) || '';

  const [uppy] = useState(() => {
    const u = new Uppy({
      restrictions: {
        maxNumberOfFiles: 1,
        allowedFileTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
      },
      autoProceed: true,
    });

    u.use(Transloadit, {
      params: {
        auth: { key: process.env.NEXT_PUBLIC_TRANSLOADIT_KEY || '' },
        template_id: '',
        steps: {
          export: {
            use: ":original",
            robot: "/upload/handle"
          }
        }
      },
      waitForEncoding: true,
    });

    u.on('transloadit:complete', (assembly) => {
      if (assembly.results && assembly.results.export && assembly.results.export.length > 0) {
        const url = assembly.results.export[0].ssl_url;
        updateNodeData(id, { image_url: url });
      } else if (assembly.uploads && assembly.uploads.length > 0) {
        const url = assembly.uploads[0].ssl_url;
        updateNodeData(id, { image_url: url });
      }
    });

    return u;
  });

  useEffect(() => {}, [uppy]);

  return (
    <div style={{
      background: '#1a1a1a',
      border: data.executionState === 'running' ? '1px solid #ca8a04' : '1px solid #2a2a2a',
      borderRadius: '12px',
      minWidth: '240px',
      padding: '12px',
      color: 'white',
      fontFamily: 'inherit',
      position: 'relative'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          <ImageIcon style={{ width: 14, height: 14, color: '#ca8a04' }} />
          Upload Image
        </div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {!imageUrl ? (
          <div className="uppy-dark-theme" style={{ background: '#111111', borderRadius: '6px', overflow: 'hidden' }}>
            <Dashboard 
              uppy={uppy} 
              height={150} 
              hideUploadButton 
              proudlyDisplayPoweredByUppy={false}
              theme="dark"
            />
          </div>
        ) : (
          <div className="relative group">
            <img src={imageUrl} alt="Uploaded" style={{ width: '100%', maxHeight: '120px', objectFit: 'cover', borderRadius: '6px', border: '1px solid #2a2a2a' }} />
            <button 
              onClick={() => updateNodeData(id, { image_url: '' })}
              className="absolute top-2 right-2 p-1 bg-red-500/80 text-white rounded opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      <Handle 
        type="target" 
        position={Position.Left}
        id="input"
        style={{ 
          background: '#ca8a04',
          width: 12, 
          height: 12, 
          border: '2px solid #1a1a1a',
          left: -6
        }} 
      />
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
