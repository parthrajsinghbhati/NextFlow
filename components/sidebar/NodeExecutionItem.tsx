import { format } from "date-fns";
import { AlertTriangle, ImageIcon, FileText } from "lucide-react";

export function NodeExecutionItem({ exec, label, isLast }: { exec: any, label: string, isLast: boolean }) {
  const getNodeDuration = (exec: any) => {
    if (!exec.startedAt || !exec.completedAt) return null;
    return ((new Date(exec.completedAt).getTime() - new Date(exec.startedAt).getTime()) / 1000).toFixed(2);
  };

  const formatOutput = (exec: any) => {
    const out = exec.outputData?.output;
    if (!out) return { type: 'text', text: 'No output generated' };
    if (out === '[base64 image]') return { type: 'image', text: 'Image output' };
    if (typeof out === 'string' && (out.startsWith('data:image/') || out.startsWith('http'))) {
      return { type: 'image', text: 'Image output' };
    }
    const outStr = typeof out === 'string' ? out : JSON.stringify(out);
    return { type: 'text', text: outStr.substring(0, 150) + (outStr.length > 150 ? '...' : '') };
  };

  const nodeDur = getNodeDuration(exec);
  const output = formatOutput(exec);

  return (
    <div className={`px-4 py-2.5 ${!isLast ? 'border-b border-[#1f1f1f]' : ''}`}>
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2">
          <div
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ background: exec.status === 'completed' ? '#22c55e' : exec.status === 'failed' ? '#ef4444' : '#eab308' }}
          />
          <span className="text-[12px] font-semibold text-gray-200">{label}</span>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {nodeDur && (
            <span className="text-[10px] text-gray-500 font-mono">{nodeDur}s</span>
          )}
        </div>
      </div>

      {exec.startedAt && (
        <div className="text-[10px] text-gray-600 mb-2 font-mono flex items-center gap-1">
          <span>{format(new Date(exec.startedAt), 'HH:mm:ss.SSS')}</span>
          {exec.completedAt && (
            <>
              <span className="text-gray-700">→</span>
              <span>{format(new Date(exec.completedAt), 'HH:mm:ss.SSS')}</span>
            </>
          )}
        </div>
      )}

      {exec.error && (
        <div className="flex items-start gap-2 mt-2 p-2.5 rounded-md bg-red-950/30 border border-red-900/40">
          <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-[11px] text-red-400 break-words leading-relaxed">{exec.error}</p>
        </div>
      )}

      {!exec.error && (
        <div className="mt-2 p-2.5 rounded-md bg-[#0a0a0a] border border-[#222]">
          {output.type === 'image' ? (
            <div className="flex items-center gap-2 text-[11px] text-green-500 font-medium">
              <ImageIcon className="w-3.5 h-3.5" />
              Image Output Captured
            </div>
          ) : (
            <div className="flex items-start gap-2">
              <FileText className="w-3.5 h-3.5 text-gray-500 flex-shrink-0 mt-0.5" />
              <p className={`text-[11px] break-words leading-relaxed whitespace-pre-wrap ${output.text === 'No output generated' ? 'text-gray-600 italic' : 'text-gray-300'}`}>{output.text}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
