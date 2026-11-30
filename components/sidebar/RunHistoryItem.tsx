import { formatDistanceToNow } from "date-fns";
import { ChevronDown, ChevronRight, CheckCircle2, XCircle, Loader2, Clock, Timer, Eye, EyeOff } from "lucide-react";
import { NodeExecutionItem } from "./NodeExecutionItem";

const NODE_TYPE_LABELS: Record<string, string> = {
  text:         'Text',
  uploadImage:  'Upload Image',
  uploadVideo:  'Upload Video',
  llm:          'LLM',
  cropImage:    'Crop Image',
  extractFrame: 'Extract Frame',
  imageGen:     'Image Gen',
};

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'completed': return <CheckCircle2 className="w-3.5 h-3.5" style={{ color: '#10b981' }} />;
    case 'failed':    return <XCircle      className="w-3.5 h-3.5" style={{ color: '#ef4444' }} />;
    case 'running':   return <Loader2     className="w-3.5 h-3.5 animate-spin" style={{ color: '#f59e0b' }} />;
    default:          return <Clock       className="w-3.5 h-3.5" style={{ color: '#6b7280' }} />;
  }
};

const getStatusStyle = (status: string) => {
  switch (status) {
    case 'completed': return { borderLeftColor: '#10b981', statusClass: 'status-completed' };
    case 'failed':    return { borderLeftColor: '#ef4444', statusClass: 'status-failed' };
    case 'running':   return { borderLeftColor: '#f59e0b', statusClass: 'status-running' };
    default:          return { borderLeftColor: '#4a4455', statusClass: 'status-default' };
  }
};

const calcDuration = (executions: any[], status: string) => {
  if (!executions.length) return null;
  const starts = executions.map((e: any) => new Date(e.startedAt).getTime()).filter(Boolean);
  const ends   = executions.map((e: any) => new Date(e.completedAt).getTime()).filter(Boolean);
  if (starts.length && ends.length && status !== 'running') {
    return ((Math.max(...ends) - Math.min(...starts)) / 1000).toFixed(2);
  }
  return null;
};

const totalNodes  = (run: any) => run.executions?.length ?? 0;
const passedNodes = (run: any) => run.executions?.filter((e: any) => e.status === 'completed').length ?? 0;
const failedNodes = (run: any) => run.executions?.filter((e: any) => e.status === 'failed').length ?? 0;

interface RunHistoryItemProps {
  run: any;
  idx: number;
  totalRuns: number;
  isExpanded: boolean;
  toggleRun: (run: any) => void;
  previewRunId: string | null;
  setPreviewRun: (run: any) => void;
  onDelete: (run: any) => void;
}

export function RunHistoryItem({ run, idx, totalRuns, isExpanded, toggleRun, previewRunId, setPreviewRun, onDelete }: RunHistoryItemProps) {
  const executions  = run.executions || [];
  const duration    = calcDuration(executions, run.status);
  const passed      = passedNodes(run);
  const failed      = failedNodes(run);
  const total       = totalNodes(run);
  const { borderLeftColor, statusClass } = getStatusStyle(run.status);
  const isPreviewing = previewRunId === run.id;

  return (
    <div
      className={`shrink-0 rounded-xl overflow-hidden transition-all ${statusClass}`}
      style={{
        background: isPreviewing ? 'rgba(245, 158, 11, 0.06)' : 'rgba(27, 27, 35, 0.8)',
        border: isPreviewing
          ? '1px solid rgba(245, 158, 11, 0.3)'
          : '1px solid rgba(255, 255, 255, 0.06)',
        borderLeft: `3px solid ${borderLeftColor}`,
        boxShadow: isPreviewing ? '0 0 16px rgba(245, 158, 11, 0.1)' : 'none',
      }}
    >
      {/* Header row */}
      <div
        className="px-3 py-2.5 flex items-start gap-2.5 cursor-pointer transition-colors"
        style={{ background: 'transparent' }}
        role="button" tabIndex={0} aria-expanded={isExpanded}
        onKeyDown={event => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); toggleRun(run); } }}
        onClick={() => toggleRun(run)}
        onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.background = 'rgba(255,255,255,0.03)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.background = 'transparent'; }}
      >
        {/* Expand/status */}
        <div className="flex items-center gap-1.5 flex-shrink-0 mt-0.5">
          {isExpanded
            ? <ChevronDown className="w-3 h-3" style={{ color: 'rgba(255,255,255,0.3)' }} />
            : <ChevronRight className="w-3 h-3" style={{ color: 'rgba(255,255,255,0.3)' }} />
          }
          {getStatusIcon(run.status)}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold" style={{ color: '#e4e1ed' }}>
              Run {run.id.slice(0, 8)}
            </span>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {!['pending','running'].includes(run.status) && <button className="nf-btn-icon" aria-label="Delete run" title="Delete run" onClick={event => { event.stopPropagation(); onDelete(run); }}>×</button>}
              {duration && (
                <span
                  className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded"
                  style={{
                    background: 'rgba(255,255,255,0.05)',
                    color: 'rgba(255,255,255,0.5)',
                  }}
                >
                  <Timer className="w-2.5 h-2.5" />{duration}s
                </span>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPreviewRun(isPreviewing ? null : run);
                }}
                className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-md transition-all"
                style={isPreviewing
                  ? { background: 'rgba(245,158,11,0.15)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.3)' }
                  : { background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.4)', border: '1px solid rgba(255,255,255,0.08)' }
                }
                onMouseEnter={e => {
                  if (!isPreviewing) {
                    (e.currentTarget as HTMLButtonElement).style.color = '#e4e1ed';
                    (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.08)';
                  }
                }}
                onMouseLeave={e => {
                  if (!isPreviewing) {
                    (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.4)';
                    (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.05)';
                  }
                }}
              >
                {isPreviewing ? <EyeOff className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
                {isPreviewing ? 'Hide' : 'Preview'}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between mt-1.5">
            <span className="text-[11px]" style={{ color: 'rgba(255,255,255,0.3)' }}>
              {formatDistanceToNow(new Date(run.createdAt), { addSuffix: true })}
            </span>
            {total > 0 && (
              <span className="flex items-center gap-1.5 text-[10px] font-medium">
                <span className="nf-badge nf-badge-success">
                  <CheckCircle2 className="w-2.5 h-2.5" /> {passed}
                </span>
                {failed > 0 && (
                  <span className="nf-badge nf-badge-error">
                    <XCircle className="w-2.5 h-2.5" /> {failed}
                  </span>
                )}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Expanded execution list */}
      {isExpanded && executions.length > 0 && (
        <div
          className="animate-fade-in-up"
          style={{ borderTop: '1px solid rgba(255,255,255,0.05)', background: 'rgba(13,13,22,0.5)' }}
        >
          {executions.map((exec: any, eIdx: number) => {
            const label  = NODE_TYPE_LABELS[exec.nodeType] ?? exec.nodeType;
            const isLast = eIdx === executions.length - 1;
            return <NodeExecutionItem key={exec.id} exec={exec} label={label} isLast={isLast} detailsLoaded={run.detailsLoaded===true} />;
          })}
        </div>
      )}

      {isExpanded && executions.length === 0 && (
        <div
          className="px-4 py-3 text-[11px] italic"
          style={{ borderTop: '1px solid rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.25)' }}
        >
          No node executions recorded
        </div>
      )}
    </div>
  );
}
