import { Panel } from "@xyflow/react";

interface PreviewPanelProps {
  previewRunId: string | null;
  applyPreview: () => void;
  setPreviewRun: (val: null) => void;
}

export function PreviewPanel({ previewRunId, applyPreview, setPreviewRun }: PreviewPanelProps) {
  if (!previewRunId) return null;

  return (
    <Panel position="top-center" className="mt-14 bg-amber-950/90 border border-amber-900/50 p-3 rounded-lg flex items-center gap-4 shadow-xl z-20 backdrop-blur-sm">
      <span className="text-amber-200 text-sm font-medium">Previewing Historical Run</span>
      <div className="flex gap-2">
        <button 
          onClick={() => applyPreview()}
          className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold rounded transition-colors"
        >
          Restore
        </button>
        <button 
          onClick={() => setPreviewRun(null)}
          className="px-3 py-1 bg-[#1a1a1a] hover:bg-[#2a2a2a] text-gray-300 text-xs font-semibold rounded border border-[#333] transition-colors"
        >
          Cancel
        </button>
      </div>
    </Panel>
  );
}
