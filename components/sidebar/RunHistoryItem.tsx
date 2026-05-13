import { formatDistanceToNow } from "date-fns";
import { ChevronDown, ChevronRight, CheckCircle2, XCircle, Loader2, Clock, Timer } from "lucide-react";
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

const getStatusIcon = (status: string, size = 'w-4 h-4') => {
  switch (status) {
    case 'completed': return <CheckCircle2 className={`${size} text-green-500`} />;
    case 'failed':    return <XCircle      className={`${size} text-red-500`}   />;
    case 'running':   return <Loader2      className={`${size} text-yellow-400 animate-spin`} />;
    default:          return <Clock        className={`${size} text-gray-500`}  />;
  }
};

const getStatusColor = (status: string) => {
  switch (status) {
    case 'completed': return 'border-l-[3px] border-l-green-500 bg-[#161616] border-y border-r border-[#262626]';
    case 'failed':    return 'border-l-[3px] border-l-red-500 bg-[#161616] border-y border-r border-[#262626]';
    case 'running':   return 'border-l-[3px] border-l-yellow-500 bg-[#161616] border-y border-r border-[#262626]';
    default:          return 'border-l-[3px] border-l-gray-500 bg-[#161616] border-y border-r border-[#262626]';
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
}

export function RunHistoryItem({ run, idx, totalRuns, isExpanded, toggleRun, previewRunId, setPreviewRun }: RunHistoryItemProps) {
  const executions = run.executions || [];
  const duration   = calcDuration(executions, run.status);
  const passed     = passedNodes(run);
  const failed     = failedNodes(run);
  const total      = totalNodes(run);

  return (
    <div
      className={`shrink-0 rounded-lg overflow-hidden transition-all shadow-sm ${getStatusColor(run.status)} ${previewRunId === run.id ? 'ring-1 ring-amber-500/50 bg-[#1c1a17]' : ''}`}
    >
      <div
        className="px-3 py-3 flex items-start gap-3 cursor-pointer hover:bg-white/[0.03] transition-colors"
        onClick={() => toggleRun(run)}
      >
        <div className="flex items-center gap-2 flex-shrink-0 mt-0.5">
          {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-gray-500" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-500" />}
          {getStatusIcon(run.status, 'w-4 h-4')}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-gray-200">Run #{totalRuns - idx}</span>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {duration && (
                <span className="flex items-center gap-1 text-[11px] text-gray-400 font-mono">
                  <Timer className="w-3 h-3" />{duration}s
                </span>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); setPreviewRun(previewRunId === run.id ? null : run); }}
                className={`ml-2 px-2 py-0.5 text-[10px] font-medium rounded border transition-colors ${previewRunId === run.id ? 'bg-amber-500/20 text-amber-500 border-amber-500/50' : 'bg-[#1a1a1a] text-gray-400 border-[#333] hover:text-white hover:bg-[#2a2a2a]'}`}
              >
                {previewRunId === run.id ? 'Hide Preview' : 'Preview Canvas'}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between mt-1.5">
            <span className="text-[11px] text-gray-500">
              {formatDistanceToNow(new Date(run.createdAt), { addSuffix: true })}
            </span>
            {total > 0 && (
              <span className="flex items-center gap-1.5 text-[11px] font-medium">
                <span className="text-green-500 bg-green-500/10 px-1.5 py-0.5 rounded flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> {passed}</span>
                {failed > 0 && <span className="text-red-500 bg-red-500/10 px-1.5 py-0.5 rounded flex items-center gap-1"><XCircle className="w-3 h-3"/> {failed}</span>}
              </span>
            )}
          </div>
        </div>
      </div>

      {isExpanded && executions.length > 0 && (
        <div className="border-t border-[#2a2a2a] bg-[#111111]">
          {executions.map((exec: any, eIdx: number) => {
            const label  = NODE_TYPE_LABELS[exec.nodeType] ?? exec.nodeType;
            const isLast = eIdx === executions.length - 1;
            return <NodeExecutionItem key={exec.id} exec={exec} label={label} isLast={isLast} />;
          })}
        </div>
      )}

      {isExpanded && executions.length === 0 && (
        <div className="px-4 py-3 text-[11px] text-gray-600 italic border-t border-[#2a2a2a]/60 bg-[#0d0d0d]/60">
          No node executions recorded
        </div>
      )}
    </div>
  );
}
