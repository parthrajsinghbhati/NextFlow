"use client";

import { useUser, useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus, Search, ChevronDown, LayoutGrid, FileEdit, Trash2, Workflow, LogOut } from "lucide-react";
import toast from "react-hot-toast";

type WorkflowType = {
  id: string;
  name: string;
  updatedAt: string;
  thumbnail?: string;
};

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
      {/* Hero Section */}
      <div className="w-full h-[400px] bg-gradient-to-br from-[#1a1a1a] to-[#0a0a0a] flex items-center justify-between px-16 relative overflow-hidden">
        
        {/* Left Content */}
        <div className="max-w-xl z-10 space-y-6">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-600/20">
            <Workflow className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-5xl font-bold tracking-tight">Node Editor</h1>
          <p className="text-gray-400 text-lg leading-relaxed">
            Nodes is the most powerful way to operate NextFlow. Connect every tool and model into complex automated pipelines.
          </p>
          <button 
            onClick={handleCreateWorkflow}
            className="bg-white text-black px-8 py-3 rounded-full font-semibold hover:bg-gray-100 transition-colors flex items-center gap-2"
          >
            New Workflow <span className="text-xl">→</span>
          </button>
        </div>

        {/* Right Floating Nodes (Decorative) */}
        <div className="hidden lg:block relative w-[500px] h-full">
          <div className="absolute top-20 right-20 w-64 p-4 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-2xl rotate-3 opacity-80">
            <div className="flex justify-between items-center mb-4">
              <span className="text-xs font-semibold text-gray-400 uppercase">Upload Image</span>
            </div>
            <div className="w-full h-8 bg-[#111111] rounded border border-[#2a2a2a]"></div>
          </div>
          <div className="absolute top-48 right-40 w-64 p-4 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-2xl -rotate-6 opacity-80">
            <div className="flex justify-between items-center mb-4">
              <span className="text-xs font-semibold text-gray-400 uppercase">Crop Image</span>
            </div>
            <div className="w-full h-8 bg-[#111111] rounded border border-[#2a2a2a]"></div>
          </div>
          <div className="absolute top-32 right-[-20px] w-64 p-4 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-2xl rotate-12 opacity-80">
            <div className="flex justify-between items-center mb-4">
              <span className="text-xs font-semibold text-gray-400 uppercase">LLM</span>
            </div>
            <div className="w-full h-20 bg-[#111111] rounded border border-[#2a2a2a]"></div>
          </div>
        </div>
      </div>

      {/* Tabs Section */}
      <div className="bg-[#111111] border-b border-[#2a2a2a] px-16 py-4 flex items-center justify-between">
        <div className="flex gap-2">
          <button className="px-4 py-2 rounded-full bg-white text-black text-sm font-medium">Projects</button>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input 
              type="text" 
              placeholder="Search..." 
              className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-full pl-9 pr-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-gray-500 w-64"
            />
          </div>
          <button className="flex items-center gap-2 text-sm text-gray-400 hover:text-white">
            Last viewed <ChevronDown className="w-4 h-4" />
          </button>
          <button className="p-2 text-gray-400 hover:text-white rounded-md hover:bg-[#1a1a1a]">
            <LayoutGrid className="w-5 h-5" />
          </button>
          <button
            onClick={async () => { await signOut(); router.push('/sign-in'); }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-400 hover:text-red-400 hover:bg-[#1a1a1a] rounded-md transition-colors border border-[#2a2a2a] hover:border-red-900/30"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </div>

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
              <div key={workflow.id} className="group relative flex flex-col gap-3">
                <div 
                  className="aspect-video bg-gradient-to-br from-[#1a1a1a] to-[#111111] rounded-xl border border-[#2a2a2a] overflow-hidden cursor-pointer hover:scale-[1.02] transition-transform relative"
                  onClick={() => router.push(`/workflow/${workflow.id}`)}
                >
                  {workflow.thumbnail && (
                    <img src={workflow.thumbnail} alt={workflow.name} className="w-full h-full object-cover" />
                  )}
                  {/* Delete Button */}
                  <button 
                    onClick={(e) => handleDelete(workflow.id, e)}
                    className="absolute top-2 right-2 p-2 bg-black/60 rounded-md opacity-0 group-hover:opacity-100 hover:bg-red-500/80 transition-all"
                  >
                    <Trash2 className="w-4 h-4 text-white" />
                  </button>
                </div>

                <div className="flex flex-col">
                  {editingId === workflow.id ? (
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => handleRename(workflow.id)}
                      onKeyDown={(e) => e.key === 'Enter' && handleRename(workflow.id)}
                      className="bg-[#1a1a1a] text-white font-semibold text-sm border border-[#2a2a2a] rounded px-2 py-1 outline-none"
                      autoFocus
                    />
                  ) : (
                    <div className="flex items-center gap-2 group/name">
                      <h3 
                        className="text-white font-semibold cursor-pointer truncate"
                        onClick={() => { setEditingId(workflow.id); setEditName(workflow.name); }}
                      >
                        {workflow.name}
                      </h3>
                      <FileEdit className="w-3 h-3 text-gray-500 opacity-0 group-hover/name:opacity-100 transition-opacity" />
                    </div>
                  )}
                  <span className="text-gray-500 text-xs mt-1">
                    Edited {new Date(workflow.updatedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))
          )}

        </div>
      </div>
    </div>
  );
}
