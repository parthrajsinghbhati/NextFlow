"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { formatDistanceToNow, format } from "date-fns";
import {
  RotateCcw, GripVertical, Activity, Zap, PanelRightClose, PanelRightOpen
} from "lucide-react";
import { useWorkflowStore } from "@/store/workflowStore";
import toast from "react-hot-toast";

const MIN_WIDTH = 240;
const MAX_WIDTH = 560;
const DEFAULT_WIDTH = 300;

import { RunHistoryItem } from "./RunHistoryItem";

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
                />
              );
            })
          )}
        </div>
        )}
      </div>
    </div>
  );
}
