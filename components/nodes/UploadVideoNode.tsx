import { useState, useEffect } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';
import { X, Video as VideoIcon } from 'lucide-react';
import Uppy from '@uppy/core';
import Dashboard from '@uppy/react/dashboard';
import Transloadit from '@uppy/transloadit';

import '@uppy/core/css/style.min.css';
import '@uppy/dashboard/css/style.min.css';

export function UploadVideoNode({ id, data }: NodeProps) {
  const { updateNodeData, removeNode } = useWorkflowStore();
  const videoUrl = (data.video_url as string) || '';

  const [uppy] = useState(() => {
    const u = new Uppy({
      restrictions: {
        maxNumberOfFiles: 1,
        allowedFileTypes: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'],
      },
      autoProceed: true,
    });

    u.use(Transloadit, {
      params: {
        auth: { key: process.env.NEXT_PUBLIC_TRANSLOADIT_KEY || '' },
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
        updateNodeData(id, { video_url: url });
      } else if (assembly.uploads && assembly.uploads.length > 0) {
        const url = assembly.uploads[0].ssl_url;
        updateNodeData(id, { video_url: url });
      }
    });

    return u;
  });

  useEffect(() => {
    // In React 18 strict mode, closing Uppy on unmount causes errors
    // because the component remounts immediately with the dead Uppy instance.
  }, [uppy]);

  return (
    <div className={`w-72 bg-[#1a1a1a] border ${data.executionState === 'running' ? 'border-[#7c3aed] node-running' : 'border-[#2a2a2a]'} rounded-lg shadow-xl overflow-hidden relative`}>
      <div className="bg-[#222] p-2 flex justify-between items-center border-b border-[#2a2a2a]">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-300 uppercase tracking-wider">
          <VideoIcon className="w-3 h-3 text-[#7c3aed]" />
          Upload Video
        </div>
        <button onClick={() => removeNode(id)} className="text-gray-500 hover:text-red-400 transition-colors">
          <X className="w-3 h-3" />
        </button>
      </div>
      
      <div className="p-3 flex flex-col gap-3">
        {!videoUrl ? (
          <div className="uppy-dark-theme">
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
            <video src={videoUrl} controls className="w-full max-h-[150px] object-cover rounded border border-[#333]" />
            <button 
              onClick={() => updateNodeData(id, { video_url: '' })}
              className="absolute top-2 right-2 p-1 bg-red-500/80 text-white rounded opacity-0 group-hover:opacity-100 transition-opacity z-10"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="output"
        className="w-3 h-3 bg-[#7c3aed] border-2 border-[#1a1a1a]"
      />
    </div>
  );
}
