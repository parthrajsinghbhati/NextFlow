"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { formatDistanceToNow, format } from "date-fns";
import {
  ChevronDown, ChevronRight, CheckCircle2, XCircle, Clock,
  Loader2, RotateCcw, GripVertical, Activity, Image as ImageIcon,
  FileText, AlertTriangle, Timer, Hash, Zap, PanelRightClose, PanelRightOpen
} from "lucide-react";
import { useWorkflowStore } from "@/store/workflowStore";
import toast from "react-hot-toast";

const MIN_WIDTH = 240;
const MAX_WIDTH = 560;
const DEFAULT_WIDTH = 300;

const NODE_TYPE_LABELS: Record<string, string> = {
  text:         'Text',
  uploadImage:  'Upload Image',
  uploadVideo:  'Upload Video',
  llm:          'LLM',
  cropImage:    'Crop Image',
  extractFrame: 'Extract Frame',
  imageGen:     'Image Gen',
};

export function RightSidebar() {
  const workflowId        = useWorkflowStore(s => s.workflowId);
  const setPreviewRun     = useWorkflowStore(s => s.setPreviewRun);
  const previewRunId      = useWorkflowStore(s => s.previewRunId);

  const [runs, setRuns]           = useState<any[]>([]);
  const [expandedRuns, setExpandedRuns] = useState<Record<string, boolean>>({});
  const [width, setWidth]         = useState(DEFAULT_WIDTH);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const isResizing  = useRef(false);
  const startX      = useRef(0);
  const startWidth  = useRef(DEFAULT_WIDTH);

  // ── Data fetching ────────────────────────────────────────────────────────────
  const fetchHistory = useCallback(async () => {
    if (!workflowId) return;
    try {
      const res = await fetch(`/api/history?workflowId=${workflowId}`);
      if (res.ok) setRuns(await res.json());
    } catch (err) {
      console.error("Failed to fetch history", err);
    }
  }, [workflowId]);

  useEffect(() => {
    setRuns([]);
    fetchHistory();
  }, [workflowId]);

  useEffect(() => {
    const isRunning = runs.some(r => r.status === "running");
    const interval  = setInterval(fetchHistory, isRunning ? 2000 : 8000);
    return () => clearInterval(interval);
  }, [runs, fetchHistory]);

  // ── Resizable sidebar ───────────────────────────────────────────────────────
  const onMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current   = true;
    startX.current       = e.clientX;
    startWidth.current   = width;
    document.body.style.cursor     = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [width]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!isResizing.current) return;
      const delta    = startX.current - e.clientX;
      const newWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth.current + delta));
      setWidth(newWidth);
    };
    const onMouseUp = () => {
      if (isResizing.current) {
        isResizing.current             = false;
        document.body.style.cursor     = '';
        document.body.style.userSelect = '';
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const toggleRun = (run: any) => {
    setExpandedRuns(prev => ({ ...prev, [run.id]: !prev[run.id] }));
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

  const getNodeDuration = (exec: any) => {
    if (!exec.startedAt || !exec.completedAt) return null;
    return ((new Date(exec.completedAt).getTime() - new Date(exec.startedAt).getTime()) / 1000).toFixed(2);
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

  const getExecStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return '#166534';
      case 'failed':    return '#7f1d1d';
      case 'running':   return '#713f12';
      default:          return '#1f2937';
    }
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

  const totalNodes  = (run: any) => run.executions?.length ?? 0;
  const passedNodes = (run: any) => run.executions?.filter((e: any) => e.status === 'completed').length ?? 0;
  const failedNodes = (run: any) => run.executions?.filter((e: any) => e.status === 'failed').length ?? 0;

  return (
    <div
      className={`h-full bg-[#111111] border-l border-[#2a2a2a] flex flex-row z-10 flex-shrink-0 relative transition-all duration-300 ${isCollapsed ? 'w-12' : ''}`}
      style={!isCollapsed ? { width } : {}}
    >
      {/* Drag handle */}
      {!isCollapsed && (
        <div
          className="absolute left-0 top-0 h-full w-2 cursor-col-resize z-20 flex items-center justify-center group"
          onMouseDown={onMouseDown}
          title="Drag to resize"
        >
          <GripVertical className="w-3 h-3 text-gray-700 group-hover:text-gray-500 transition-colors" />
        </div>
      )}

      {/* Content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* Header */}
        <div className={`px-4 py-3 border-b border-[#2a2a2a] flex items-center flex-shrink-0 ${isCollapsed ? 'justify-center px-0' : 'justify-between'}`}>
          {!isCollapsed && (
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#ca8a04]" />
              <div>
                <h2 className="text-sm font-semibold text-gray-200 tracking-wide">Run History</h2>
                <p className="text-[10px] text-gray-600">This workflow only</p>
              </div>
            </div>
          )}
          <div className={`flex items-center gap-2 ${isCollapsed ? 'flex-col' : ''}`}>
            {!isCollapsed && runs.length > 0 && (
              <span className="text-[10px] text-gray-600 bg-[#1a1a1a] px-2 py-0.5 rounded-full border border-[#2a2a2a]">
                {runs.length} run{runs.length !== 1 ? 's' : ''}
              </span>
            )}
            {!isCollapsed && (
              <button
                onClick={fetchHistory}
                className="p-1 text-gray-500 hover:text-gray-300 rounded hover:bg-[#222] transition-colors"
                title="Refresh"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1 text-gray-500 hover:text-gray-300 rounded hover:bg-[#222] transition-colors"
              title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isCollapsed ? <PanelRightOpen className="w-4 h-4" /> : <PanelRightClose className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {!isCollapsed && (
          <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5 pb-10 custom-scrollbar">
          {!workflowId ? (
            <div className="flex flex-col items-center justify-center mt-20 gap-2 opacity-50">
              <Activity className="w-8 h-8 text-gray-600" />
              <p className="text-gray-500 text-sm text-center">Open a workflow to see its history</p>
            </div>
          ) : runs.length === 0 ? (
            <div className="flex flex-col items-center justify-center mt-20 gap-2 opacity-50">
              <Zap className="w-8 h-8 text-gray-600" />
              <p className="text-gray-500 text-sm">No runs yet</p>
              <p className="text-gray-600 text-xs text-center">Hit "Run" to execute this workflow</p>
            </div>
          ) : (
            runs.map((run, idx) => {
              const isExpanded = expandedRuns[run.id] ?? (idx === 0);
              const executions = run.executions || [];
              const duration   = calcDuration(executions, run.status);
              const passed     = passedNodes(run);
              const failed     = failedNodes(run);
              const total      = totalNodes(run);

              return (
                <div
                  key={run.id}
                  className={`shrink-0 rounded-lg overflow-hidden transition-all shadow-sm ${getStatusColor(run.status)} ${previewRunId === run.id ? 'ring-1 ring-amber-500/50 bg-[#1c1a17]' : ''}`}
                >
                  {/* Run header row */}
                  <div
                    className="px-3 py-3 flex items-start gap-3 cursor-pointer hover:bg-white/[0.03] transition-colors"
                    onClick={() => toggleRun(run)}
                  >
                    <div className="flex items-center gap-2 flex-shrink-0 mt-0.5">
                      {isExpanded
                        ? <ChevronDown  className="w-3.5 h-3.5 text-gray-500" />
                        : <ChevronRight className="w-3.5 h-3.5 text-gray-500" />}
                      {getStatusIcon(run.status, 'w-4 h-4')}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-gray-200">
                          Run #{runs.length - idx}
                        </span>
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

                      {/* Meta row */}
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

                  {/* Expanded executions */}
                  {isExpanded && executions.length > 0 && (
                    <div className="border-t border-[#2a2a2a] bg-[#111111]">
                      {executions.map((exec: any, eIdx: number) => {
                        const nodeDur = getNodeDuration(exec);
                        const output  = formatOutput(exec);
                        const label   = NODE_TYPE_LABELS[exec.nodeType] ?? exec.nodeType;
                        const isLast  = eIdx === executions.length - 1;

                        return (
                          <div
                            key={exec.id}
                            className={`px-4 py-2.5 ${!isLast ? 'border-b border-[#1f1f1f]' : ''}`}
                          >
                            {/* Node exec header */}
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

                            {/* Timestamps */}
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

                            {/* Error */}
                            {exec.error && (
                              <div className="flex items-start gap-2 mt-2 p-2.5 rounded-md bg-red-950/30 border border-red-900/40">
                                <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                                <p className="text-[11px] text-red-400 break-words leading-relaxed">{exec.error}</p>
                              </div>
                            )}

                            {/* Output preview */}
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
                      })}
                    </div>
                  )}

                  {/* Empty executions state */}
                  {isExpanded && executions.length === 0 && (
                    <div className="px-4 py-3 text-[11px] text-gray-600 italic border-t border-[#2a2a2a]/60 bg-[#0d0d0d]/60">
                      No node executions recorded
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        )}
      </div>
    </div>
  );
}
