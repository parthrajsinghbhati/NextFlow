"use client";

import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { ChevronDown, ChevronRight, CheckCircle2, XCircle, Clock, Loader2 } from "lucide-react";
import { useWorkflowStore } from "@/store/workflowStore";

export function RightSidebar() {
  const workflowId = useWorkflowStore(s => s.workflowId);
  const [runs, setRuns] = useState<any[]>([]);
  const [expandedRuns, setExpandedRuns] = useState<Record<string, boolean>>({});

  const fetchHistory = async () => {
    if (!workflowId) return;
    try {
      const res = await fetch(`/api/history?workflowId=${workflowId}`);
      if (res.ok) setRuns(await res.json());
    } catch (err) {
      console.error("Failed to fetch history", err);
    }
  };

  // Re-fetch when workflowId changes (navigating between workflows)
  useEffect(() => {
    setRuns([]);
    fetchHistory();
  }, [workflowId]);

  useEffect(() => {
    const isRunning = runs.some(r => r.status === "running");
    const interval = setInterval(fetchHistory, isRunning ? 3000 : 10000);
    return () => clearInterval(interval);
  }, [runs, workflowId]);

  const toggleRun = (runId: string) =>
    setExpandedRuns(prev => ({ ...prev, [runId]: !prev[runId] }));

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed": return <CheckCircle2 className="w-4 h-4 text-green-500" />;
      case "failed":    return <XCircle      className="w-4 h-4 text-red-500"   />;
      case "running":   return <Loader2      className="w-4 h-4 text-yellow-500 animate-spin" />;
      default:          return <Clock        className="w-4 h-4 text-gray-500"  />;
    }
  };

  return (
    <div className="w-72 h-full bg-[#111111] border-l border-[#2a2a2a] flex flex-col z-10">
      <div className="p-4 border-b border-[#2a2a2a]">
        <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">
          Run History
        </h2>
        <p className="text-[10px] text-gray-600 mt-1">This workflow only</p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
        {!workflowId ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-gray-500 text-sm text-center">Open a workflow to see history</p>
          </div>
        ) : runs.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-gray-500 text-sm">No runs yet</p>
          </div>
        ) : (
          runs.map((run, idx) => {
            const isExpanded = expandedRuns[run.id] || (idx === 0 && run.status === "running");
            const executions = run.executions || [];

            let duration = "";
            if (executions.length > 0) {
              const startTimes = executions.map((e: any) => new Date(e.startedAt).getTime()).filter(Boolean);
              const endTimes   = executions.map((e: any) => new Date(e.completedAt).getTime()).filter(Boolean);
              if (startTimes.length > 0 && endTimes.length > 0 && run.status !== "running") {
                duration = `${((Math.max(...endTimes) - Math.min(...startTimes)) / 1000).toFixed(1)}s`;
              }
            }

            return (
              <div key={run.id} className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg overflow-hidden">
                <div
                  className="p-3 flex items-center justify-between cursor-pointer hover:bg-[#222] transition-colors"
                  onClick={() => toggleRun(run.id)}
                >
                  <div className="flex items-center gap-2">
                    {isExpanded ? <ChevronDown className="w-4 h-4 text-gray-500" /> : <ChevronRight className="w-4 h-4 text-gray-500" />}
                    {getStatusIcon(run.status)}
                    <div className="flex flex-col">
                      <span className="text-xs text-gray-300 font-medium">Run #{runs.length - idx}</span>
                      <span className="text-[10px] text-gray-500">{formatDistanceToNow(new Date(run.createdAt), { addSuffix: true })}</span>
                    </div>
                  </div>
                  {duration && <span className="text-xs text-gray-500">{duration}</span>}
                </div>

                {isExpanded && (
                  <div className="p-3 pt-0 border-t border-[#2a2a2a]/50 bg-[#151515] text-xs">
                    <div className="mt-2 flex flex-col gap-2 relative pl-2 border-l border-[#333] ml-2">
                      {executions.map((exec: any) => {
                        const execDuration = exec.startedAt && exec.completedAt
                          ? `${((new Date(exec.completedAt).getTime() - new Date(exec.startedAt).getTime()) / 1000).toFixed(1)}s`
                          : "";
                        return (
                          <div key={exec.id} className="relative">
                            <div className="absolute -left-[13px] top-1.5 w-2 h-px bg-[#333]" />
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-gray-400 font-medium flex items-center gap-1">
                                {exec.nodeType} {getStatusIcon(exec.status)}
                              </span>
                              {execDuration && <span className="text-gray-600">{execDuration}</span>}
                            </div>
                            {exec.error && (
                              <div className="ml-2 pl-2 border-l border-red-900/50 text-red-400 text-[10px] break-words">
                                {exec.error}
                              </div>
                            )}
                            {exec.outputData && (
                              <div className="ml-2 pl-2 border-l border-[#333] text-gray-500 text-[10px] break-words">
                                {JSON.stringify(exec.outputData).substring(0, 60)}…
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {executions.length === 0 && (
                        <div className="text-gray-600 italic">No nodes executed</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
