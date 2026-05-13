"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { LeftSidebar } from "@/components/sidebar/LeftSidebar";
import { RightSidebar } from "@/components/sidebar/RightSidebar";
import { WorkflowCanvas } from "@/components/canvas/WorkflowCanvas";
import { ReactFlowProvider } from "@xyflow/react";
import { useWorkflowStore } from "@/store/workflowStore";
import { Loader2 } from "lucide-react";
import { WorkflowHeader } from "./WorkflowHeader";
import { useRouter, useParams } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import toast from "react-hot-toast";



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


  const autoSaveBeacon = useCallback(() => {
    if (loading) return;
    const { nodes: n, edges: e, workflowName: name, workflowId: wid } = stateRef.current;
    if (!wid || wid === 'new' || wid === 'default') return;
    const payload = JSON.stringify({ name, nodes: n, edges: e });
    const blob = new Blob([payload], { type: 'application/json' });
    navigator.sendBeacon(`/api/workflows/${wid}`, blob);
  }, [loading]);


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

  const handleDelete = useCallback(async () => {
    if (!confirm("Are you sure you want to delete this workflow? This action cannot be undone.")) return;
    
    setIsSaving(true);
    try {
      const res = await fetch(`/api/workflows/${workflowId}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Workflow deleted");
        router.push("/");
      } else {
        toast.error("Failed to delete workflow");
        setIsSaving(false);
      }
    } catch (err) {
      toast.error("An error occurred");
      setIsSaving(false);
    }
  }, [workflowId, router]);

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

        <WorkflowHeader
          workflowName={workflowName}
          isEditingName={isEditingName}
          isSaving={isSaving}
          isRunning={isRunning}
          lastSaved={lastSaved}
          setWorkflowName={setWorkflowName}
          setIsEditingName={setIsEditingName}
          handleBack={handleBack}
          handleSave={handleSave}
          handleRun={handleRun}
          handleDelete={handleDelete}
          handleSignOut={handleSignOut}
        />


        <div className="flex flex-1 overflow-hidden relative">
          <LeftSidebar />
          <WorkflowCanvas workflowName={workflowName} isRunning={isRunning} />
          <RightSidebar />
        </div>
      </div>
    </ReactFlowProvider>
  );
}
