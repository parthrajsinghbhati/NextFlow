import { Search, Type, Image, Video, Brain, Crop, Frame } from "lucide-react";
import { useState } from "react";
import { useWorkflowStore } from "@/store/workflowStore";
import { useReactFlow } from "@xyflow/react";

const NODE_TYPES = [
  { id: 'text',         label: 'Text',          icon: Type,  color: '#ffffff', bg: 'rgba(255,255,255,0.08)'  },
  { id: 'uploadImage',  label: 'Upload Image',   icon: Image, color: '#ffffff', bg: 'rgba(255,255,255,0.08)'  },
  { id: 'uploadVideo',  label: 'Upload Video',   icon: Video, color: '#ffffff', bg: 'rgba(255,255,255,0.08)'  },
  { id: 'llm',          label: 'LLM',            icon: Brain, color: '#ffffff', bg: 'rgba(255,255,255,0.08)'  },
  { id: 'cropImage',    label: 'Crop Image',     icon: Crop,  color: '#ffffff', bg: 'rgba(255,255,255,0.08)'  },
  { id: 'extractFrame', label: 'Extract Frame',  icon: Frame, color: '#ffffff', bg: 'rgba(255,255,255,0.08)'  },
];

export function LeftSidebar() {
  const [search, setSearch] = useState("");
  const addNode = useWorkflowStore(s => s.addNode);
  const reactFlow = useReactFlow();

  const onDragStart = (event: React.DragEvent, nodeType: string) => {
    event.dataTransfer.setData('application/reactflow', nodeType);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleAddNode = (type: string) => {
    const viewport = reactFlow.getViewport();
    const center = {
      x: (window.innerWidth / 2 - viewport.x) / viewport.zoom,
      y: (window.innerHeight / 2 - viewport.y) / viewport.zoom,
    };
    addNode(type, center);
  };

  const filteredNodes = NODE_TYPES.filter(n =>
    n.label.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div
      className="nf-left-sidebar h-full flex flex-col z-10 flex-shrink-0"
      style={{
        width: '256px',
        background: 'rgba(15, 15, 15, 0.85)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderRight: '1px solid rgba(255, 255, 255, 0.06)',
      }}
    >
      {/* Search */}
      <div className="nf-palette-detail p-4 pb-3">
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5"
            style={{ color: 'rgba(255,255,255,0.3)' }}
          />
          <input
            type="text"
            placeholder="Search nodes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="nf-input w-full"
            style={{ paddingLeft: '32px', fontSize: '13px' }}
          />
        </div>
      </div>

      {/* Label */}
      <div className="nf-palette-detail px-4 pb-2">
        <span
          className="nf-node-label"
          style={{ fontSize: '10px', letterSpacing: '0.1em' }}
        >
          Quick Access
        </span>
      </div>

      {/* Node items */}
      <div className="flex-1 overflow-y-auto px-3 pb-4 custom-scrollbar flex flex-col gap-1.5">
        {filteredNodes.map((node) => {
          const Icon = node.icon;
          return (
            <button
              key={node.id}
              aria-label={`Add ${node.label} node`}
              title={node.label}
              draggable
              onDragStart={(e) => onDragStart(e, node.id)}
              onClick={() => handleAddNode(node.id)}
              className="flex items-center gap-3 p-3 rounded-xl text-sm text-left cursor-grab active:cursor-grabbing transition-all duration-200 group"
              style={{
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
                color: '#ccc3d8',
              }}
              onMouseEnter={e => {
                const el = e.currentTarget;
                el.style.borderColor = 'rgba(255,255,255, 0.4)';
                el.style.background = 'rgba(255,255,255, 0.07)';
                el.style.boxShadow = '0 0 16px rgba(255,255,255, 0.1)';
              }}
              onMouseLeave={e => {
                const el = e.currentTarget;
                el.style.borderColor = 'rgba(255, 255, 255, 0.07)';
                el.style.background = 'rgba(255, 255, 255, 0.03)';
                el.style.boxShadow = 'none';
              }}
            >
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ background: node.bg }}
              >
                <Icon style={{ width: 14, height: 14, color: node.color }} />
              </div>
              <span className="nf-palette-detail font-medium text-xs" style={{ color: '#ccc3d8' }}>
                {node.label}
              </span>
              <span className="nf-palette-detail ml-auto text-[10px] opacity-0 group-hover:opacity-60 transition-opacity"
                style={{ color: '#ffffff' }}
              >
                drag
              </span>
            </button>
          );
        })}

        {filteredNodes.length === 0 && (
          <div className="text-xs text-center py-8" style={{ color: 'rgba(255,255,255,0.25)' }}>
            No nodes found
          </div>
        )}
      </div>

      {/* Footer hint */}
      <div
        className="nf-palette-detail px-4 py-3 text-center text-[10px]"
        style={{
          borderTop: '1px solid rgba(255,255,255,0.05)',
          color: 'rgba(255,255,255,0.2)',
          letterSpacing: '0.04em',
        }}
      >
        Drag or click to add
      </div>
    </div>
  );
}
