import { Trash2, FileEdit, Workflow, ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";

export type WorkflowType = {
  id: string;
  name: string;
  updatedAt: string;
  thumbnail?: string;
};

interface WorkflowCardProps {
  workflow: WorkflowType;
  editingId: string | null;
  editName: string;
  setEditingId: (id: string | null) => void;
  setEditName: (name: string) => void;
  handleDelete: (id: string, e: React.MouseEvent) => void;
  handleRename: (id: string) => void;
}

export function WorkflowCard({
  workflow,
  editingId,
  editName,
  setEditingId,
  setEditName,
  handleDelete,
  handleRename,
}: WorkflowCardProps) {
  const router = useRouter();

  return (
    <div
      className="group relative flex flex-col overflow-hidden"
      style={{
        background: 'rgba(15, 15, 15, 0.8)',
        border: '1px solid rgba(255, 255, 255, 0.07)',
        borderRadius: '14px',
        backdropFilter: 'blur(12px)',
        transition: 'border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease',
        cursor: 'pointer',
      }}
      onMouseEnter={e => {
        const el = e.currentTarget as HTMLDivElement;
        el.style.borderColor = 'rgba(255, 255, 255, 0.35)';
        el.style.boxShadow = '0 0 32px rgba(255, 255, 255, 0.1), 0 4px 24px rgba(0,0,0,0.3)';
        el.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={e => {
        const el = e.currentTarget as HTMLDivElement;
        el.style.borderColor = 'rgba(255, 255, 255, 0.07)';
        el.style.boxShadow = 'none';
        el.style.transform = 'translateY(0)';
      }}
      onClick={() => router.push(`/workflow/${workflow.id}`)}
    >
      {/* Thumbnail area */}
      <div
        style={{
          aspectRatio: '16/9',
          background: 'linear-gradient(135deg, #1a1a1a 0%, #0a0a0a 100%)',
          borderBottom: '1px solid rgba(255,255,255,0.05)',
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Background grid pattern */}
        <div
          style={{
            position: 'absolute', inset: 0,
            backgroundImage: `radial-gradient(circle, rgba(255,255,255,0.04) 1px, transparent 1px)`,
            backgroundSize: '24px 24px',
          }}
        />
        {workflow.thumbnail ? (
          <img src={workflow.thumbnail} alt={workflow.name} style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0 }} />
        ) : (
          <div
            style={{
              width: '44px', height: '44px', borderRadius: '12px',
              background: 'rgba(15, 15, 15, 0.7)',
              border: '1px solid rgba(255,255,255, 0.12)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              position: 'relative',
            }}
          >
            <Workflow style={{ width: 20, height: 20, color: '#ffffff' }} />
          </div>
        )}

        {/* Hover overlay */}
        <div
          className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
          style={{ background: 'rgba(255,255,255, 0.04)', backdropFilter: 'blur(2px)' }}
        />

        {/* Open arrow */}
        <div
          className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-all duration-200"
          style={{ transform: 'translateY(4px)' }}
          onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)'; }}
        >
          <div style={{ background: 'rgba(37,99,235,0.8)', borderRadius: '8px', padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ArrowRight style={{ width: 13, height: 13, color: 'white' }} />
          </div>
        </div>

        {/* Delete button */}
        <button
          onClick={(e) => handleDelete(workflow.id, e)}
          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-all duration-200"
          style={{
            background: 'rgba(239, 68, 68, 0.75)',
            border: 'none', borderRadius: '8px',
            padding: '6px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            backdropFilter: 'blur(4px)',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(239,68,68,0.95)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(239,68,68,0.75)'; }}
        >
          <Trash2 style={{ width: 13, height: 13, color: 'white' }} />
        </button>
      </div>

      {/* Footer */}
      <div
        style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '4px' }}
        onClick={(e) => e.stopPropagation()}
      >
        {editingId === workflow.id ? (
          <input
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={() => handleRename(workflow.id)}
            onKeyDown={(e) => e.key === 'Enter' && handleRename(workflow.id)}
            className="nf-input"
            style={{ fontSize: '14px', fontWeight: 600 }}
            autoFocus
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <div
            className="flex items-center gap-2 group/name"
            onClick={(e) => { e.stopPropagation(); setEditingId(workflow.id); setEditName(workflow.name); }}
          >
            <h3 style={{ color: '#e4e1ed', fontWeight: 600, fontSize: '14px', cursor: 'pointer', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {workflow.name}
            </h3>
            <FileEdit style={{ width: 12, height: 12, color: 'rgba(255,255,255,0.3)', flexShrink: 0 }} className="opacity-0 group-hover/name:opacity-100 transition-opacity" />
          </div>
        )}
        <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: '11px' }}>
          {formatDistanceToNow(new Date(workflow.updatedAt), { addSuffix: true })}
        </span>
      </div>
    </div>
  );
}
