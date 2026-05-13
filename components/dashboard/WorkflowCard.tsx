import { Trash2, FileEdit } from "lucide-react";
import { useRouter } from "next/navigation";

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
  handleRename
}: WorkflowCardProps) {
  const router = useRouter();

  return (
    <div className="group relative flex flex-col gap-3">
      <div 
        className="aspect-video bg-gradient-to-br from-[#1a1a1a] to-[#111111] rounded-xl border border-[#2a2a2a] overflow-hidden cursor-pointer hover:scale-[1.02] transition-transform relative"
        onClick={() => router.push(`/workflow/${workflow.id}`)}
      >
        {workflow.thumbnail && (
          <img src={workflow.thumbnail} alt={workflow.name} className="w-full h-full object-cover" />
        )}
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
  );
}
