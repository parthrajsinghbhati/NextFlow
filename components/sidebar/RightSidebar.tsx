"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import {
  RotateCcw, GripVertical, Activity, Zap, PanelRightClose, PanelRightOpen
} from "lucide-react";
import { useWorkflowStore } from "@/store/workflowStore";

const MIN_WIDTH = 240;
const MAX_WIDTH = 560;
const DEFAULT_WIDTH = 300;

import { RunHistoryItem } from "./RunHistoryItem";
import { responseError } from "@/lib/runClient";
import {acceptRunDetails,hasCurrentRunDetails,mergeRunSummary} from '@/lib/runHistory';

export function RightSidebar() {
  const workflowId          = useWorkflowStore(s => s.workflowId);
  const preview = useWorkflowStore(s => s.setPreviewRun);
  const isExecuting = useWorkflowStore(s => s.isRunning);
  const previewRunId         = useWorkflowStore(s => s.previewRunId);
  const lastRunCompletedAt   = useWorkflowStore((s: any) => s.lastRunCompletedAt);

  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState('');
  const [runs, setRuns]                   = useState<any[]>([]);
  const [expandedRuns, setExpandedRuns]   = useState<Record<string, boolean>>({});
  const expandedRef=useRef<Record<string,boolean>>({});
  const details=useRef(new Map<string,any>());
  const [width, setWidth]                 = useState(DEFAULT_WIDTH);
  const [isCollapsed, setIsCollapsed]     = useState(false);
  useEffect(() => { if (window.matchMedia('(max-width: 900px)').matches) setIsCollapsed(true); }, []);
  const isResizing  = useRef(false);
  const startX      = useRef(0);
  const startWidth  = useRef(DEFAULT_WIDTH);

  const loadDetails = useCallback(async (run: any) => {
    try {
      const response=await fetch(`/api/runs/${run.id}`,{cache:'no-store'});
      if(!response.ok)throw new Error('Could not load run details');
      const detail=await response.json();
      if(useWorkflowStore.getState().workflowId!==workflowId)return null;
      const cached=details.current.get(run.id);
      if(!acceptRunDetails(detail,cached))return cached;
      const loaded={...detail,detailsLoaded:true};details.current.set(run.id,loaded);
      setRuns(previous=>previous.map(r=>r.id===run.id&&acceptRunDetails(loaded,r)?loaded:r));
      return loaded;
    }catch{
      if(useWorkflowStore.getState().workflowId===workflowId)setHistoryError('Could not load run details. Please retry.');
      return null;
    }
  },[workflowId]);
  const fetchHistory = useCallback(async () => {
    if (!workflowId) return;
    try {
      const res = await fetch(`/api/history?workflowId=${workflowId}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Could not load history');
      const data = await res.json();
      if (useWorkflowStore.getState().workflowId !== workflowId) return;
      setRuns(data.items.map((run:any)=>mergeRunSummary(run,details.current.get(run.id))));
      setNextCursor(data.nextCursor); setHistoryError('');
      const visible=new Set(data.items.map((run:any)=>run.id));
      for(const id of details.current.keys())if(!visible.has(id))details.current.delete(id);
      for(const run of data.items)if(expandedRef.current[run.id]&&!hasCurrentRunDetails(run,details.current.get(run.id)))void loadDetails(run);
    } catch { if (useWorkflowStore.getState().workflowId === workflowId) setHistoryError('Could not load history. Use Refresh to retry.'); }
  }, [workflowId,loadDetails]);
  const loadMore = async () => {
    if (!nextCursor) return;
    try {
    const res = await fetch(`/api/history?workflowId=${workflowId}&cursor=${nextCursor}`);
    if (!res.ok) { setHistoryError('Could not load more runs'); return; }
    const data = await res.json();
    if (useWorkflowStore.getState().workflowId !== workflowId) return;
    setRuns(previous => [...previous, ...data.items.filter((r: any) => !previous.some(p => p.id === r.id))]); setNextCursor(data.nextCursor);
    } catch { setHistoryError('Could not load older runs. Please retry.'); }
  };
  const deleteRun = async (run: any) => {
    if (!confirm('Delete this run and its recorded results?')) return;
    try {
      const response = await fetch(`/api/runs/${run.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseError(response));
      if (previewRunId === run.id) preview(null);
      details.current.delete(run.id);
      setRuns(previous => previous.filter(r => r.id !== run.id));
    } catch (error) { setHistoryError(error instanceof Error ? error.message : 'Could not delete run'); }
  };
  const setPreviewRun = async (run: any) => {
    if (!run) { preview(null); return; }
    const detail = await loadDetails(run); if (detail) preview(detail);
  };
  useEffect(() => {
    details.current.clear();expandedRef.current={};
    setRuns([]); setExpandedRuns({}); setNextCursor(null);
    void fetchHistory();
    const refresh = () => { if (!document.hidden) void fetchHistory(); };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [fetchHistory]);
  useEffect(() => { if (isExecuting) void fetchHistory(); }, [isExecuting, fetchHistory]);
  useEffect(() => { if (lastRunCompletedAt) void fetchHistory(); }, [lastRunCompletedAt, fetchHistory]);
  const hasActiveRuns = isExecuting || runs.some(r => ['pending','running'].includes(r.status));
  useEffect(() => {
    if (!hasActiveRuns || isCollapsed) return;
    const interval = setInterval(() => { if (!document.hidden) void fetchHistory(); }, 5000);
    return () => clearInterval(interval);
  }, [hasActiveRuns, isCollapsed, fetchHistory]);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current  = true;
    startX.current      = e.clientX;
    startWidth.current  = width;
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
      if (isResizing.current) { document.body.style.cursor = ''; document.body.style.userSelect = ''; }
    };
  }, []);

  const toggleRun = (run: any) => {
    const expand = !expandedRef.current[run.id];
    expandedRef.current={...expandedRef.current,[run.id]:expand};
    setExpandedRuns(previous => ({ ...previous, [run.id]: expand }));
    if (expand) void loadDetails(run);
  };

  const sidebarStyle: React.CSSProperties = {
    background: 'rgba(15, 15, 15, 0.85)',
    backdropFilter: 'blur(20px)',
    WebkitBackdropFilter: 'blur(20px)',
    borderLeft: '1px solid rgba(255, 255, 255, 0.06)',
    transition: 'width 0.15s ease',
    ...(isCollapsed ? { width: '48px' } : { width }),
  };

  return (
    <div
      className={`nf-history-sidebar h-full flex flex-row z-10 flex-shrink-0 relative ${isCollapsed ? "" : "nf-history-open"}`}
      style={sidebarStyle}
    >
      {/* Resize handle */}
      {!isCollapsed && (
        <div
          className="absolute left-0 top-0 h-full w-1.5 cursor-col-resize z-20 flex items-center justify-center group"
          role="separator"
          aria-label="Resize run history"
          aria-orientation="vertical"
          tabIndex={0}
          onKeyDown={event => { if (event.key === "ArrowLeft") setWidth(w => Math.min(MAX_WIDTH, w + 20)); if (event.key === "ArrowRight") setWidth(w => Math.max(MIN_WIDTH, w - 20)); }}
          onMouseDown={onMouseDown}
          title="Drag to resize"
        >
          <GripVertical className="w-3 h-3 opacity-0 group-hover:opacity-40 transition-opacity" style={{ color: '#ffffff' }} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* Header */}
        <div
          className={`px-4 py-3 flex items-center flex-shrink-0 ${isCollapsed ? 'justify-center px-0' : 'justify-between'}`}
          style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}
        >
          {!isCollapsed && (
            <div className="flex items-center gap-2.5">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center"
                style={{ background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.2)' }}
              >
                <Activity className="w-3.5 h-3.5" style={{ color: '#f59e0b' }} />
              </div>
              <div>
                <h2 className="text-sm font-semibold tracking-wide" style={{ color: '#e4e1ed' }}>Run History</h2>
                <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.3)' }}>This workflow only</p>
              </div>
            </div>
          )}

          <div className={`flex items-center gap-1.5 ${isCollapsed ? 'flex-col' : ''}`}>
            {!isCollapsed && runs.length > 0 && (
              <span
                className="text-[10px] px-2 py-0.5 rounded-full"
                style={{
                  background: 'rgba(255,255,255, 0.08)',
                  border: '1px solid rgba(255,255,255, 0.15)',
                  color: '#ffffff',
                }}
              >
                {runs.length} run{runs.length !== 1 ? 's' : ''}
              </span>
            )}
            {!isCollapsed && (
              <button
                onClick={fetchHistory}
                className="nf-btn-icon"
                title="Refresh"
                style={{ padding: '5px' }}
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="nf-btn-icon"
              aria-label={isCollapsed ? "Expand run history" : "Collapse run history"}
              aria-expanded={!isCollapsed}
              title={isCollapsed ? "Expand" : "Collapse"}
              style={{ padding: '5px' }}
            >
              {isCollapsed
                ? <PanelRightOpen className="w-4 h-4" />
                : <PanelRightClose className="w-4 h-4" />
              }
            </button>
          </div>
        </div>

        {/* Content */}
        {!isCollapsed && (
          <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2 pb-10 custom-scrollbar">
            {historyError && <p role="alert" className="text-xs text-red-300">{historyError}</p>}
            {!workflowId ? (
              <div className="flex flex-col items-center justify-center mt-20 gap-3 opacity-40">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  <Activity className="w-5 h-5" style={{ color: '#958da1' }} />
                </div>
                <p className="text-sm text-center" style={{ color: '#958da1' }}>Open a workflow to see its history</p>
              </div>
            ) : runs.length === 0 ? (
              <div className="flex flex-col items-center justify-center mt-20 gap-3 opacity-50">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center"
                  style={{ background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.15)' }}
                >
                  <Zap className="w-5 h-5" style={{ color: '#f59e0b' }} />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium" style={{ color: '#ccc3d8' }}>No runs yet</p>
                  <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>Hit &quot;Run Workflow&quot; to start</p>
                </div>
              </div>
            ) : (
              runs.map((run, idx) => {
                const isExpanded = expandedRuns[run.id] ?? false;
                return (
                  <RunHistoryItem
                    key={run.id}
                    run={run}
                    idx={idx}
                    totalRuns={runs.length}
                    isExpanded={isExpanded}
                    toggleRun={toggleRun}
                    previewRunId={previewRunId}
                    setPreviewRun={setPreviewRun}
                    onDelete={deleteRun}
                  />
                );
              })
            )}
            {nextCursor && <button className="nf-btn-ghost" onClick={() => { void loadMore(); }}>Load older runs</button>}
          </div>
        )}
      </div>
    </div>
  );
}
