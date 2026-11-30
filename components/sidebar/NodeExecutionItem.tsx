import { format } from "date-fns";
import { AlertTriangle, ImageIcon, FileText, Zap, Image, Video, Crop, Film, Type } from "lucide-react";

// Same color coding as node icon badges
const NODE_TYPE_COLORS: Record<string, { color: string; bg: string; border: string; label: string; Icon: any }> = {
  llm:          { color: '#60a5fa', bg: 'rgba(96,165,250,0.1)',  border: 'rgba(96,165,250,0.2)',  label: 'LLM',          Icon: Zap },
  text:         { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)',   border: 'rgba(245,158,11,0.2)',   label: 'Text',         Icon: Type },
  uploadImage:  { color: '#60a5fa', bg: 'rgba(96,165,250,0.1)',   border: 'rgba(96,165,250,0.2)',   label: 'Upload Image', Icon: Image },
  uploadVideo:  { color: '#f87171', bg: 'rgba(248,113,113,0.1)',  border: 'rgba(248,113,113,0.2)',  label: 'Upload Video', Icon: Video },
  cropImage:    { color: '#34d399', bg: 'rgba(52,211,153,0.1)',   border: 'rgba(52,211,153,0.2)',   label: 'Crop Image',   Icon: Crop },
  extractFrame: { color: '#fb923c', bg: 'rgba(251,146,60,0.1)',   border: 'rgba(251,146,60,0.2)',   label: 'Extract Frame',Icon: Film },
  imageGen:     { color: '#e879f9', bg: 'rgba(232,121,249,0.1)',  border: 'rgba(232,121,249,0.2)',  label: 'Image Gen',    Icon: Zap },
};

export function NodeExecutionItem({ exec, label, isLast, detailsLoaded=true }: { exec: any; label: string; isLast: boolean; detailsLoaded?: boolean }) {
  const getNodeDuration = (exec: any) => {
    if (!exec.startedAt || !exec.completedAt) return null;
    return ((new Date(exec.completedAt).getTime() - new Date(exec.startedAt).getTime()) / 1000).toFixed(2);
  };

  const formatOutput = (exec: any) => {
    if(!detailsLoaded)return {type:'text',text:'Loading result…'};
    const out = exec.outputData?.output;
    if (!out) return { type: 'text', text: 'No output generated' };
    if (out === '[base64 image]') return { type: 'image', text: 'Image output' };
    if (typeof out === 'string' && (out.startsWith('data:image/') || out.startsWith('http') || out.startsWith('/api/assets/'))) {
      return { type: 'image', text: 'Image output' };
    }
    const outStr = typeof out === 'string' ? out : JSON.stringify(out);
    return { type: 'text', text: outStr.substring(0, 200) + (outStr.length > 200 ? '…' : '') };
  };

  const nodeDur = getNodeDuration(exec);
  const output  = formatOutput(exec);

  const typeInfo = NODE_TYPE_COLORS[exec.nodeType] ?? {
    color: '#9ca3af', bg: 'rgba(156,163,175,0.1)', border: 'rgba(156,163,175,0.2)', label: exec.nodeType ?? 'Node', Icon: FileText,
  };
  const { Icon } = typeInfo;

  const statusColor =
    exec.status === 'completed' ? '#10b981' :
    ['failed','blocked','cancelled'].includes(exec.status) ? '#ef4444' : '#f59e0b';

  const statusLabel =
    exec.status === 'completed' ? 'done' :
    exec.status === 'failed' ? 'error' : exec.status==='blocked'?'blocked':exec.status==='cancelled'?'cancelled':exec.status==='pending'?'pending':'running';

  return (
    <div
      style={{
        padding: '10px 14px',
        borderBottom: isLast ? 'none' : '1px solid rgba(255,255,255,0.04)',
      }}
    >
      {/* Node header: icon badge + name + status + duration */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Colored node-type badge */}
          <div
            style={{
              width: '22px', height: '22px', borderRadius: '6px', flexShrink: 0,
              background: typeInfo.bg,
              border: `1px solid ${typeInfo.border}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Icon style={{ width: 11, height: 11, color: typeInfo.color }} />
          </div>

          {/* Node label */}
          <span style={{ fontSize: '12px', fontWeight: 600, color: '#e4e1ed' }}>{label}</span>

          {/* Node type badge */}
          <span
            style={{
              fontSize: '9px', fontWeight: 600, letterSpacing: '0.06em',
              color: typeInfo.color,
              background: typeInfo.bg,
              border: `1px solid ${typeInfo.border}`,
              borderRadius: '999px',
              padding: '1px 6px',
              textTransform: 'uppercase',
            }}
          >
            {typeInfo.label}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {/* Duration */}
          {nodeDur && (
            <span style={{ fontSize: '10px', fontFamily: 'monospace', color: 'rgba(255,255,255,0.3)' }}>
              {nodeDur}s
            </span>
          )}
          {/* Status pill */}
          <span
            style={{
              fontSize: '9px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
              color: statusColor,
              background: `${statusColor}14`,
              border: `1px solid ${statusColor}40`,
              borderRadius: '999px',
              padding: '1px 7px',
            }}
          >
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Timestamp */}
      {exec.startedAt && (
        <div style={{ fontSize: '9px', fontFamily: 'monospace', color: 'rgba(255,255,255,0.2)', marginBottom: '8px', display: 'flex', gap: '4px' }}>
          <span>{format(new Date(exec.startedAt), 'HH:mm:ss.SSS')}</span>
          {exec.completedAt && (
            <>
              <span style={{ color: 'rgba(255,255,255,0.1)' }}>→</span>
              <span>{format(new Date(exec.completedAt), 'HH:mm:ss.SSS')}</span>
            </>
          )}
        </div>
      )}

      {/* Error */}
      {exec.error && (
        <div
          style={{
            display: 'flex', alignItems: 'flex-start', gap: '8px',
            padding: '8px 10px', borderRadius: '8px',
            background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
          }}
        >
          <AlertTriangle style={{ width: 12, height: 12, flexShrink: 0, marginTop: '1px', color: '#f87171' }} />
          <p style={{ fontSize: '11px', color: '#f87171', lineHeight: 1.5, margin: 0, wordBreak: 'break-word' }}>
            {exec.error}
          </p>
        </div>
      )}

      {/* Output */}
      {!exec.error && (
        <div
          style={{
            padding: '8px 10px', borderRadius: '8px',
            background: 'rgba(255,255,255,0.025)',
            border: '1px solid rgba(255,255,255,0.06)',
          }}
        >
          {output.type === 'image' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '11px', fontWeight: 500, color: '#34d399' }}>
              <ImageIcon style={{ width: 12, height: 12 }} />
              Image Output Captured
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '7px' }}>
              <FileText style={{ width: 12, height: 12, flexShrink: 0, marginTop: '1px', color: 'rgba(255,255,255,0.2)' }} />
              <p
                style={{
                  fontSize: '11px',
                  lineHeight: 1.6,
                  margin: 0,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  color: output.text === 'No output generated' ? 'rgba(255,255,255,0.2)' : '#ccc3d8',
                }}
              >
                {output.text}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
