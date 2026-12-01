/* eslint-disable @next/next/no-img-element -- Legacy thumbnails are displayed directly from their storage URLs. */
"use client";

import { useUser, useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Plus, LogOut, Workflow, Clock, Trash2, FileEdit, Search, ChevronDown, Image, Brain, Scissors, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { responseError } from "@/lib/runClient";
import { WorkflowLoading } from "@/components/WorkflowLoading";

// ─── Templates (complex workflows) ───────────────────────────────────────────
const TEMPLATES = [
  {
    id: "visual-content-creator",
    title: "Visual Content Creator",
    description: "Upload an image + extract a frame from video → LLM analyzes both → second LLM writes a LinkedIn post.",
    badge: "IMG + VIDEO → FRAME → LLM → LLM",
    nodes: [
      { id: "n-img",    type: "uploadImage",   data: { executionState: "idle" },                                                                                  position: { x: 40,  y: 60  } },
      { id: "n-vid",    type: "uploadVideo",    data: { executionState: "idle" },                                                                                  position: { x: 40,  y: 260 } },
      { id: "n-frame",  type: "extractFrame",   data: { timestamp: "0:03", executionState: "idle" },                                                               position: { x: 360, y: 260 } },
      { id: "n-sys",    type: "text",           data: { text: "You are a visual content analyst. Analyze the provided image and video frame in detail.", executionState: "idle" }, position: { x: 40, y: 480 } },
      { id: "n-llm1",   type: "llm",            data: { model: "qwen/qwen3.8-27b", system_prompt: "You are a visual content analyst.", user_message: "Describe the connected images in detail.", executionState: "idle" }, position: { x: 680, y: 160 } },
      { id: "n-task",   type: "text",           data: { text: "Write an engaging LinkedIn post based on the visual analysis above. Include relevant hashtags.", executionState: "idle" }, position: { x: 680, y: 440 } },
      { id: "n-llm2",   type: "llm",            data: { model: "openai/gpt-oss-120b", system_prompt: "You are a LinkedIn content expert. Write viral, engaging posts.", executionState: "idle" }, position: { x: 1020, y: 280 } },
    ],
    edges: [
      { id: "e1", source: "n-img",   target: "n-llm1",  sourceHandle: "output", targetHandle: "images"       },
      { id: "e2", source: "n-vid",   target: "n-frame",  sourceHandle: "video_url", targetHandle: "video_url"    },
      { id: "e3", source: "n-frame", target: "n-llm1",   sourceHandle: "output", targetHandle: "images"       },
      { id: "e4", source: "n-sys",   target: "n-llm1",   sourceHandle: "output", targetHandle: "system_prompt"},
      { id: "e5", source: "n-llm1",  target: "n-llm2",   sourceHandle: "output", targetHandle: "user_message" },
      { id: "e6", source: "n-task",  target: "n-llm2",   sourceHandle: "output", targetHandle: "system_prompt"},
    ],
  },
  {
    id: "tweet-thread-writer",
    title: "Tweet Thread Writer",
    description: "Upload an image → system prompt sets the tone → LLM generates a tweet thread → second LLM refines it.",
    badge: "IMG + TEXT → LLM → LLM",
    nodes: [
      { id: "t-img",   type: "uploadImage", data: { executionState: "idle" },                                                                                   position: { x: 40,  y: 80  } },
      { id: "t-sys",   type: "text",        data: { text: "You are an expert at writing viral Twitter/X content. Analyze the provided image deeply.", executionState: "idle" }, position: { x: 40,  y: 280 } },
      { id: "t-llm1",  type: "llm",         data: { model: "qwen/qwen3.8-27b", system_prompt: "You are a Twitter content strategist.", user_message: "Analyze the connected image for a Twitter thread.", executionState: "idle" }, position: { x: 400, y: 160 } },
      { id: "t-task",  type: "text",        data: { text: "Write a 5-tweet thread based on the analysis. Start with a hook, end with a CTA. Number each tweet.", executionState: "idle" }, position: { x: 400, y: 400 } },
      { id: "t-llm2",  type: "llm",         data: { model: "openai/gpt-oss-120b", system_prompt: "You are a Twitter growth expert. Polish the thread to make it viral.", executionState: "idle" }, position: { x: 760, y: 270 } },
    ],
    edges: [
      { id: "e1", source: "t-img",  target: "t-llm1", sourceHandle: "output", targetHandle: "images"        },
      { id: "e2", source: "t-sys",  target: "t-llm1", sourceHandle: "output", targetHandle: "system_prompt" },
      { id: "e3", source: "t-llm1", target: "t-llm2", sourceHandle: "output", targetHandle: "user_message"  },
      { id: "e4", source: "t-task", target: "t-llm2", sourceHandle: "output", targetHandle: "system_prompt" },
    ],
  },
];

type WorkflowType = { revision: number; id: string; name: string; updatedAt: string; thumbnail?: string };
type SortKey = "updated_desc" | "updated_asc" | "name_asc";

function FloatingCard({ label, Icon, color, style }: { label: string; Icon: any; color: string; style?: React.CSSProperties }) {
  return (
    <div style={{ position: "absolute", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 14, padding: "14px 18px", display: "flex", alignItems: "center", gap: 10, backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", minWidth: 160, ...style }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: `${color}22`, border: `1px solid ${color}44`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Icon style={{ width: 16, height: 16, color }} />
      </div>
      <div>
        <div style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 }}>Node</div>
        <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.85)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { isLoaded, isSignedIn } = useUser();
  const { signOut } = useClerk();
  const router = useRouter();

  const [workflows, setWorkflows] = useState<WorkflowType[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);
  const creationPending = useRef(false);
  const [loading, setLoading]     = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName]   = useState("");
  const [search, setSearch]       = useState("");
  const [activeTab, setActiveTab] = useState<"projects" | "templates">("projects");
  const [sort, setSort]           = useState<SortKey>("updated_desc");
  const [showSort, setShowSort]   = useState(false);

  useEffect(() => { if (isSignedIn) router.prefetch('/workflow/new'); }, [isSignedIn, router]);

  useEffect(() => { if (isLoaded && !isSignedIn) router.push("/sign-in"); }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    if (!isSignedIn) return;
    const controller = new AbortController();
    fetch("/api/workflows", { cache: "no-store", signal: controller.signal })
      .then(async r => { if (!r.ok) throw new Error(await responseError(r)); return r.json(); })
      .then(data => { setWorkflows(data.items); setNextCursor(data.nextCursor); setLoadError(''); })
      .catch(error => { if (!controller.signal.aborted) setLoadError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [isSignedIn]);
  const loadMore = async () => {
    if (!nextCursor) return;
    try {
      const response = await fetch(`/api/workflows?cursor=${nextCursor}`);
      if (!response.ok) throw new Error(await responseError(response));
      const data = await response.json();setWorkflows(previous => [...previous,...data.items.filter((w: WorkflowType) => !previous.some(p => p.id === w.id))]);setNextCursor(data.nextCursor);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not load workflows'); }
  };
  const createWorkflow = async (name: string, nodes?: any[], edges?: any[]) => {
    if (creationPending.current) return;
    creationPending.current = true; setCreating(true);
    try {
      const res = await fetch("/api/workflows", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, nodes, edges }) });
      if (!res.ok) throw new Error(await responseError(res));
      const { id } = await res.json();router.push(`/workflow/${id}`);
      // Keep feedback visible until navigation unmounts this screen.
    } catch (error) {
      creationPending.current = false; setCreating(false);
      toast.error(error instanceof Error ? error.message : 'Could not create workflow');
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Delete this workflow?")) return;
    const res = await fetch(`/api/workflows/${id}`, { method: "DELETE" });
    if (res.ok) { setWorkflows(ws => ws.filter(w => w.id !== id)); toast.success("Deleted"); }
    else toast.error("Delete failed");
  };

  const handleRename = async (id: string) => {
    const res = await fetch(`/api/workflows/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: editName, revision: workflows.find(w => w.id === id)?.revision }) });
    if (res.ok) { const saved = await res.json();setWorkflows(ws => ws.map(w => (w.id === id ? { ...w, name: editName, revision: saved.revision, updatedAt: saved.updatedAt } : w))); setEditingId(null); }
    else toast.error(await responseError(res));
  };

  if (!isLoaded || !isSignedIn) return null;

  const sortLabels: Record<SortKey, string> = { updated_desc: "Recently edited", updated_asc: "Oldest edited", name_asc: "Name A–Z" };

  const sorted = [...workflows]
    .filter(w => w.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === "updated_desc") return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      if (sort === "updated_asc")  return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      return a.name.localeCompare(b.name);
    });

  return (
    <div style={{ minHeight: "100vh", background: "#0a0a0a", color: "white", fontFamily: "Inter, system-ui, sans-serif" }}>
      {creating && <div className="fixed inset-0 z-50"><WorkflowLoading message="Creating workflow…" /></div>}

      {/* ── Hero ── */}
      <div style={{ position: "relative", padding: "40px clamp(16px, 5vw, 64px)", overflow: "hidden", borderBottom: "1px solid #161616" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 40 }}>
          <div style={{ width: 38, height: 38, borderRadius: 11, background: "#2563eb", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 20px rgba(37,99,235,0.4)" }}>
            <Workflow style={{ width: 18, height: 18, color: "white" }} />
          </div>
        </div>
        <div style={{ maxWidth: 500 }}>
          <h1 style={{ fontSize: 44, fontWeight: 800, color: "white", margin: "0 0 14px", letterSpacing: "-0.03em", lineHeight: 1.1 }}>Node Editor</h1>
          <p style={{ fontSize: 15, color: "rgba(255,255,255,0.4)", margin: "0 0 32px", lineHeight: 1.65 }}>
            Nodes is the most powerful way to operate NextFlow. Connect every tool and model into complex automated pipelines.
          </p>
          <button
            onClick={() => createWorkflow("Untitled Workflow")}
            disabled={creating}
            aria-busy={creating}
            style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "white", color: "#0a0a0a", border: "none", borderRadius: 999, padding: "12px 28px", fontSize: 14, fontWeight: 700, cursor: "pointer", transition: "opacity 0.15s" }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.opacity = "0.85"; }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.opacity = "1"; }}
          >
            {creating ? <><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Creating…</> : <>New Workflow <span>→</span></>}
          </button>
        </div>

        {/* Floating cards — larger, with icons */}
        <div className="hidden lg:block" style={{ position: "absolute", right: 80, top: 50, width: 380, height: 240, pointerEvents: "none" }}>
          <FloatingCard label="Upload Image" Icon={Image}    color="#ffffff" style={{ top: 0,   left: 60,  transform: "rotate(-5deg)", opacity: 0.75 }} />
          <FloatingCard label="LLM"          Icon={Brain}    color="#ffffff" style={{ top: 20,  left: 160, transform: "rotate(3deg)",  opacity: 0.9  }} />
          <FloatingCard label="Crop Image"   Icon={Scissors} color="#ffffff" style={{ top: 130, left: 20,  transform: "rotate(2deg)",  opacity: 0.8  }} />
        </div>
      </div>

      {/* ── Tab bar ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 clamp(12px, 4vw, 64px)", minHeight: 54, flexWrap: "wrap", gap: 8, borderBottom: "1px solid #161616", position: "sticky", top: 0, background: "#0a0a0a", zIndex: 10 }}>
        <div style={{ display: "flex", gap: 4 }}>
          {(["projects", "templates"] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              style={{ background: activeTab === tab ? "white" : "none", color: activeTab === tab ? "#0a0a0a" : "rgba(255,255,255,0.4)", border: "none", borderRadius: 999, padding: "6px 18px", fontSize: 13, fontWeight: 600, cursor: "pointer", textTransform: "capitalize", transition: "all 0.15s" }}
            >{tab}</button>
          ))}
        </div>
        <div className="flex-wrap" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, background: "#111", border: "1px solid #1f1f1f", borderRadius: 8, padding: "6px 12px" }}>
            <Search style={{ width: 13, height: 13, color: "#444" }} />
            <input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)}
              style={{ background: "none", border: "none", outline: "none", color: "white", fontSize: 13, width: "clamp(60px, 12vw, 140px)", fontFamily: "inherit" }} />
          </div>

          {/* Sort dropdown */}
          <div style={{ position: "relative" }}>
            <button onClick={() => setShowSort(s => !s)}
              style={{ display: "flex", alignItems: "center", gap: 6, background: "#111", border: "1px solid #1f1f1f", borderRadius: 8, padding: "6px 12px", color: "rgba(255,255,255,0.5)", fontSize: 13, cursor: "pointer" }}
            >
              {sortLabels[sort]} <ChevronDown style={{ width: 12, height: 12 }} />
            </button>
            {showSort && (
              <div style={{ position: "absolute", top: "calc(100% + 6px)", right: 0, background: "#161616", border: "1px solid #2a2a2a", borderRadius: 10, padding: "4px", zIndex: 50, minWidth: 150, boxShadow: "0 8px 32px rgba(0,0,0,0.5)" }}>
                {(Object.entries(sortLabels) as [SortKey, string][]).map(([k, label]) => (
                  <button key={k} onClick={() => { setSort(k); setShowSort(false); }}
                    style={{ display: "block", width: "100%", textAlign: "left", background: sort === k ? "rgba(255,255,255,0.08)" : "none", color: sort === k ? "#ffffff" : "rgba(255,255,255,0.6)", border: "none", borderRadius: 7, padding: "8px 12px", fontSize: 13, cursor: "pointer" }}
                  >{label}</button>
                ))}
              </div>
            )}
          </div>

          <button onClick={async () => { await signOut(); router.push("/sign-in"); }}
            style={{ display: "flex", alignItems: "center", gap: 6, background: "#111", border: "1px solid #1f1f1f", borderRadius: 8, padding: "6px 12px", color: "rgba(255,255,255,0.5)", fontSize: 13, cursor: "pointer" }}
          >
            <LogOut style={{ width: 12, height: 12 }} /> Sign out
          </button>
        </div>
      </div>

      {loadError && <p role="alert" className="px-4 py-2 text-red-300">{loadError} <button onClick={() => window.location.reload()}>Retry</button></p>}
      {nextCursor && <button className="nf-btn-ghost mx-4" onClick={() => { void loadMore(); }}>Load more workflows</button>}
      {/* ── Content ── */}
      <div style={{ padding: "32px clamp(16px, 5vw, 64px) 60px" }} onClick={() => setShowSort(false)}>

        {/* Templates */}
        {activeTab === "templates" && (
          <div>
            <p style={{ fontSize: 13, color: "#444", margin: "0 0 24px" }}>Pre-built workflows with all nodes connected — just add your files and run.</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 340px), 1fr))", gap: 18 }}>
              {TEMPLATES.map(tpl => <TemplateCard key={tpl.id} tpl={tpl} onCreate={createWorkflow} creating={creating} />)}
            </div>
          </div>
        )}

        {/* Projects */}
        {activeTab === "projects" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
            <button onClick={() => createWorkflow("Untitled Workflow")}
              disabled={creating} aria-busy={creating}
              style={{ aspectRatio: "4/3", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, background: "#111", border: "2px dashed #1f1f1f", borderRadius: 12, cursor: "pointer", color: "#444", transition: "border-color 0.2s, color 0.2s" }}
              onMouseEnter={e => { const el = e.currentTarget as HTMLButtonElement; el.style.borderColor = "rgba(255,255,255,0.2)"; el.style.color = "#ffffff"; }}
              onMouseLeave={e => { const el = e.currentTarget as HTMLButtonElement; el.style.borderColor = "#1f1f1f"; el.style.color = "#444"; }}
            >
              <div style={{ width: 36, height: 36, borderRadius: 9, background: "#1a1a1a", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid #2a2a2a" }}>
                <Plus style={{ width: 18, height: 18 }} />
              </div>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{creating ? 'Creating…' : 'New Workflow'}</span>
            </button>

            {loading && Array(4).fill(0).map((_, i) => <div key={i} style={{ aspectRatio: "4/3", background: "#111", borderRadius: 12, border: "1px solid #1a1a1a" }} />)}

            {!loading && sorted.map(wf => (
              <WorkflowCard key={wf.id} wf={wf} editingId={editingId} editName={editName} setEditingId={setEditingId} setEditName={setEditName} handleDelete={handleDelete} handleRename={handleRename} onClick={() => router.push(`/workflow/${wf.id}`)} />
            ))}

            {!loading && sorted.length === 0 && search && (
              <div style={{ gridColumn: "1/-1", textAlign: "center", color: "#333", fontSize: 14, paddingTop: 48 }}>No workflows match &quot;{search}&quot;</div>
            )}
            {!loading && !loadError && workflows.length === 0 && !search && (
              <div style={{ gridColumn: "1/-1", textAlign: "center", color: "#333", fontSize: 14, paddingTop: 48 }}>No workflows yet — use Templates to get started.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TemplateCard({ tpl, onCreate, creating }: { tpl: typeof TEMPLATES[0]; onCreate: (name: string, nodes?: any[], edges?: any[]) => void; creating: boolean }) {
  const [hover, setHover] = useState(false);
  return (
    <div style={{ background: "#111", border: `1px solid ${hover ? "#2563eb40" : "#1a1a1a"}`, borderRadius: 14, padding: 24, transition: "border-color 0.2s" }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <span style={{ display: "inline-block", fontSize: 10, fontWeight: 700, color: "#60a5fa", background: "rgba(96,165,250,0.1)", border: "1px solid rgba(96,165,250,0.2)", borderRadius: 999, padding: "3px 10px", letterSpacing: "0.07em", marginBottom: 12 }}>{tpl.badge}</span>
      <h3 style={{ fontSize: 17, fontWeight: 700, color: "white", margin: "0 0 8px" }}>{tpl.title}</h3>
      <p style={{ fontSize: 13, color: "#555", margin: "0 0 18px", lineHeight: 1.65 }}>{tpl.description}</p>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 20, flexWrap: "wrap" }}>
        {tpl.nodes.map((n, i) => (
          <span key={n.id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: "#999", background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 6, padding: "4px 10px" }}>
              {n.type === "llm" ? "LLM" : n.type === "text" ? "Text" : n.type === "uploadImage" ? "Image" : n.type === "uploadVideo" ? "Video" : n.type === "extractFrame" ? "Extract Frame" : n.type}
            </span>
            {i < tpl.nodes.length - 1 && <span style={{ color: "#2a2a2a", fontSize: 14 }}>→</span>}
          </span>
        ))}
      </div>
      <button onClick={() => onCreate(tpl.title, tpl.nodes, tpl.edges)}
        disabled={creating} aria-busy={creating}
        style={{ width: "100%", padding: "11px 0", background: hover ? "#2563eb" : "#1a1a1a", color: hover ? "white" : "#555", border: `1px solid ${hover ? "#2563eb" : "#2a2a2a"}`, borderRadius: 9, fontSize: 14, fontWeight: 600, cursor: "pointer", transition: "all 0.2s" }}
      >{creating ? 'Creating…' : 'Use Template →'}</button>
    </div>
  );
}

function WorkflowCard({ wf, editingId, editName, setEditingId, setEditName, handleDelete, handleRename, onClick }: {
  wf: WorkflowType; editingId: string | null; editName: string;
  setEditingId: (id: string | null) => void; setEditName: (n: string) => void;
  handleDelete: (id: string, e: React.MouseEvent) => void; handleRename: (id: string) => void; onClick: () => void;
}) {
  const [hover, setHover] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", cursor: "pointer" }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div role="link" tabIndex={0} aria-label={`Open ${wf.name}`} onKeyDown={e => { if (e.key === "Enter") onClick(); }} onClick={onClick} style={{ aspectRatio: "4/3", background: hover ? "#181818" : "#111", border: `1px solid ${hover ? "#2a2a2a" : "#1a1a1a"}`, borderBottom: "none", borderRadius: "12px 12px 0 0", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden", transition: "background 0.2s" }}>
        <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.04) 1px, transparent 1px)", backgroundSize: "20px 20px" }} />
        {wf.thumbnail ? <img src={wf.thumbnail} alt={wf.name} style={{ width: "100%", height: "100%", objectFit: "cover", position: "absolute", inset: 0 }} /> : <Workflow style={{ width: 24, height: 24, color: "#2a2a2a", position: "relative" }} />}
        <button aria-label={`Delete ${wf.name}`} onClick={(e) => handleDelete(wf.id, e)} style={{ position: "absolute", top: 8, right: 8, opacity: hover ? 1 : 0, background: "rgba(239,68,68,0.85)", border: "none", borderRadius: 7, padding: 5, cursor: "pointer", display: "flex", alignItems: "center", transition: "opacity 0.15s" }}>
          <Trash2 style={{ width: 11, height: 11, color: "white" }} />
        </button>
      </div>
      <div style={{ padding: "8px 10px 10px", background: hover ? "#181818" : "#111", border: `1px solid ${hover ? "#2a2a2a" : "#1a1a1a"}`, borderTop: "1px solid #1a1a1a", borderRadius: "0 0 12px 12px", transition: "background 0.2s" }} onClick={e => e.stopPropagation()}>
        {editingId === wf.id ? (
          <input type="text" value={editName} autoFocus onChange={e => setEditName(e.target.value)} onBlur={() => handleRename(wf.id)} onKeyDown={e => e.key === "Enter" && handleRename(wf.id)}
            style={{ width: "100%", background: "#0a0a0a", border: "1px solid #2a2a2a", borderRadius: 6, padding: "2px 6px", fontSize: 13, color: "white", outline: "none", fontFamily: "inherit" }} onClick={e => e.stopPropagation()} />
        ) : (
          <div role="button" tabIndex={0} aria-label={`Rename ${wf.name}`} onKeyDown={e => { if (e.key === "Enter") { setEditingId(wf.id); setEditName(wf.name); } }} style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }} onClick={e => { e.stopPropagation(); setEditingId(wf.id); setEditName(wf.name); }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{wf.name}</span>
            {hover && <FileEdit style={{ width: 11, height: 11, color: "#444", flexShrink: 0 }} />}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
          <Clock style={{ width: 10, height: 10, color: "#2a2a2a" }} />
          <span style={{ fontSize: 11, color: "#3a3a3a" }}>Edited {new Date(wf.updatedAt).toLocaleDateString("en-GB")}</span>
        </div>
      </div>
    </div>
  );
}
