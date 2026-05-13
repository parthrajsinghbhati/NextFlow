"use client";

import { useUser, useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import toast from "react-hot-toast";

import { HeroSection } from "@/components/dashboard/HeroSection";
import { TabsSection } from "@/components/dashboard/TabsSection";
import { WorkflowCard, WorkflowType } from "@/components/dashboard/WorkflowCard";

export default function Dashboard() {
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  const router = useRouter();
  const [workflows, setWorkflows] = useState<WorkflowType[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.push("/sign-in");
    }
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    const fetchWorkflows = async () => {
      try {
        const res = await fetch("/api/workflows", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setWorkflows(data);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    if (isSignedIn) {
      fetchWorkflows();
    }
  }, [isSignedIn]);

  const handleCreateWorkflow = async () => {
    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Untitled Workflow" }),
      });
      if (res.ok) {
        const data = await res.json();
        router.push(`/workflow/${data.id}`);
      } else {
        toast.error("Failed to create workflow");
      }
    } catch (err) {
      toast.error("An error occurred");
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this workflow?")) return;

    try {
      const res = await fetch(`/api/workflows/${id}`, { method: "DELETE" });
      if (res.ok) {
        setWorkflows(workflows.filter(w => w.id !== id));
        toast.success("Workflow deleted");
      } else {
        toast.error("Failed to delete workflow");
      }
    } catch (err) {
      toast.error("An error occurred");
    }
  };

  const handleRename = async (id: string) => {
    try {
      const res = await fetch(`/api/workflows/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName }),
      });
      if (res.ok) {
        setWorkflows(workflows.map(w => w.id === id ? { ...w, name: editName } : w));
        setEditingId(null);
        toast.success("Workflow renamed");
      } else {
        toast.error("Failed to rename workflow");
      }
    } catch (err) {
      toast.error("An error occurred");
    }
  };

  if (!isLoaded || !isSignedIn) return null;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white font-sans">
      <HeroSection onCreateWorkflow={handleCreateWorkflow} />
      <TabsSection />

      {/* Projects Grid */}
      <div className="px-16 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          
          {/* New Workflow Card */}
          <button 
            onClick={handleCreateWorkflow}
            className="group flex flex-col items-center justify-center aspect-video bg-[#1f1f1f] border-2 border-dashed border-[#2a2a2a] rounded-xl hover:border-gray-500 hover:bg-[#252525] transition-all"
          >
            <div className="w-12 h-12 rounded-full bg-[#2a2a2a] flex items-center justify-center group-hover:scale-110 transition-transform">
              <Plus className="w-6 h-6 text-white" />
            </div>
            <span className="mt-4 font-medium text-white">New Workflow</span>
          </button>

          {loading ? (
            // Skeleton Loaders
            Array(3).fill(0).map((_, i) => (
              <div key={i} className="flex flex-col gap-3">
                <div className="aspect-video bg-[#1a1a1a] rounded-xl animate-pulse"></div>
                <div className="h-4 w-32 bg-[#1a1a1a] rounded animate-pulse"></div>
                <div className="h-3 w-24 bg-[#1a1a1a] rounded animate-pulse"></div>
              </div>
            ))
          ) : (
            workflows.map((workflow) => (
              <WorkflowCard
                key={workflow.id}
                workflow={workflow}
                editingId={editingId}
                editName={editName}
                setEditingId={setEditingId}
                setEditName={setEditName}
                handleDelete={handleDelete}
                handleRename={handleRename}
              />
            ))
          )}

        </div>
      </div>
    </div>
  );
}
