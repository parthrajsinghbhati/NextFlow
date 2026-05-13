"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { LeftSidebar } from "@/components/sidebar/LeftSidebar";
import { RightSidebar } from "@/components/sidebar/RightSidebar";
import { WorkflowCanvas } from "@/components/canvas/WorkflowCanvas";
import { ReactFlowProvider } from "@xyflow/react";
import { useWorkflowStore } from "@/store/workflowStore";
import { Loader2, ArrowLeft, Play, Save, CheckCircle2, LogOut } from "lucide-react";
import { useRouter, useParams } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import toast from "react-hot-toast";

// Removed sample workflow as user requested a clean canvas on new workflow.

export default function WorkflowPage() {
  const { setNodesAndEdges, setWorkflowId, nodes, edges, runWorkflow, setPreviewRun } = useWorkflowStore();
  const [loading, setLoading] = useState(true);
  const [workflowName, setWorkflowName] = useState("Untitled Workflow");
  const [isEditingName, setIsEditingName] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const router = useRouter();
  const params = useParams();
  const workflowId = params.id as string;
  const { signOut } = useClerk();

  // Keep a ref always pointing to the latest state so event handlers/closures stay fresh
  const stateRef = useRef({ nodes, edges, workflowName, workflowId });
  useEffect(() => {
    stateRef.current = { nodes, edges, workflowName, workflowId };
  }, [nodes, edges, workflowName, workflowId]);

  useEffect(() => {
    const initData = async () => {
      try {
        if (workflowId === 'new') {
          setWorkflowId('default');
          setNodesAndEdges([], []);
          setLoading(false);
          return;
        }

        setWorkflowId(workflowId);
        setPreviewRun(null);

        const res = await fetch(`/api/workflows/${workflowId}`);
        if (res.ok) {
          const data = await res.json();
          setWorkflowName(data.name || "Untitled Workflow");
          // Always restore exactly what was saved — empty canvas for new workflows
          if (data.nodes && data.nodes.length > 0) {
            setNodesAndEdges(data.nodes, data.edges || []);
          } else {
            setNodesAndEdges([], []);
          }
        } else {
          toast.error("Failed to load workflow");
          router.push("/");
        }
      } catch (err) {
        console.error(err);
        toast.error("An error occurred");
        router.push("/");
      } finally {
        setLoading(false);
      }
    };
    
    initData();
  }, [workflowId]);

  // Auto-save using sendBeacon (works even during page unload)
  const autoSaveBeacon = useCallback(() => {
    if (loading) return;
    const { nodes: n, edges: e, workflowName: name, workflowId: wid } = stateRef.current;
    if (!wid || wid === 'new' || wid === 'default') return;
    const payload = JSON.stringify({ name, nodes: n, edges: e });
    const blob = new Blob([payload], { type: 'application/json' });
    navigator.sendBeacon(`/api/workflows/${wid}`, blob);
  }, [loading]);

  // Auto-save on tab close / page refresh
  useEffect(() => {
    const handleUnload = () => autoSaveBeacon();
    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, [autoSaveBeacon]);

  const handleSave = useCallback(async () => {
    if (loading) return;
    const { nodes: n, edges: e, workflowName: name, workflowId: wid } = stateRef.current;
    if (!wid || wid === 'new' || wid === 'default') return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/workflows/${wid}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, nodes: n, edges: e }),
      });
      if (res.ok) {
        setLastSaved(new Date());
        toast.success("Workflow saved");
      } else {
        toast.error("Failed to save workflow");
      }
    } catch (err) {
      toast.error("An error occurred while saving");
    } finally {
      setIsSaving(false);
    }
  }, [loading]);

  // Back button: save first, then navigate
  const handleBack = useCallback(async () => {
    const { workflowId: wid } = stateRef.current;
    if (wid && wid !== 'new' && wid !== 'default') {
      await handleSave();
    }
    router.push("/");
  }, [handleSave, router]);

  const handleRun = useCallback(async () => {
    setIsRunning(true);
    toast.success('Workflow started!');
    try {
      await runWorkflow('full');
    } finally {
      setIsRunning(false);
    }
  }, [runWorkflow]);

  const handleSignOut = useCallback(async () => {
    await signOut();
    router.push('/sign-in');
  }, [signOut, router]);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#0a0a0a] text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#ca8a04]" />
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <div className="flex flex-col h-screen w-full bg-[#0a0a0a] text-gray-400 overflow-hidden">
        {/* Top Navbar */}
        <div className="flex items-center justify-between px-4 h-14 bg-[#111111] border-b border-[#2a2a2a]">
          <div className="flex items-center gap-4">
            <button 
              onClick={handleBack}
              className="text-gray-400 hover:text-white transition-colors"
              title="Save & go back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            {isEditingName ? (
              <input
                type="text"
                value={workflowName}
                onChange={(e) => setWorkflowName(e.target.value)}
                onBlur={() => {
                  setIsEditingName(false);
                  handleSave();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setIsEditingName(false);
                    handleSave();
                  }
                }}
                className="bg-[#1a1a1a] text-white font-semibold text-sm border border-[#2a2a2a] rounded px-2 py-1 outline-none"
                autoFocus
              />
            ) : (
              <h2 
                className="text-white font-semibold cursor-pointer hover:bg-[#1a1a1a] px-2 py-1 rounded transition-colors"
                onClick={() => setIsEditingName(true)}
              >
                {workflowName}
              </h2>
            )}
          </div>
          <div className="flex items-center gap-2">
            {lastSaved && !isSaving && (
              <span className="flex items-center gap-1 text-xs text-gray-500">
                <CheckCircle2 className="w-3 h-3 text-green-500" />
                Saved {lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <button 
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-2 bg-[#1a1a1a] hover:bg-[#2a2a2a] text-white px-3 py-1.5 rounded-md text-sm font-medium transition-colors border border-[#2a2a2a] disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {isSaving ? 'Saving…' : 'Save'}
            </button>
            <button 
              onClick={handleRun}
              disabled={isRunning}
              className="flex items-center gap-2 bg-[#ca8a04] hover:bg-[#a16207] text-white px-4 py-1.5 rounded-md text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {isRunning ? 'Running…' : 'Run'}
            </button>
            <div className="w-px h-6 bg-[#2a2a2a] mx-1" />
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-400 hover:text-red-400 hover:bg-[#1a1a1a] rounded-md transition-colors border border-transparent hover:border-red-900/30"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:block">Sign out</span>
            </button>
          </div>
        </div>

        {/* Canvas Area */}
        <div className="flex flex-1 overflow-hidden relative">
          <LeftSidebar />
          <WorkflowCanvas workflowName={workflowName} />
          <RightSidebar />
        </div>
      </div>
    </ReactFlowProvider>
  );
}
