import { Search, Type, Image, Video, Brain, Crop, Frame } from "lucide-react";
import { useState } from "react";
import { useWorkflowStore } from "@/store/workflowStore";
import { useReactFlow } from "@xyflow/react";

const NODE_TYPES = [
  { id: 'text',         label: 'Text',         icon: Type  },
  { id: 'uploadImage',  label: 'Upload Image',  icon: Image },
  { id: 'uploadVideo',  label: 'Upload Video',  icon: Video },
  { id: 'llm',          label: 'LLM',           icon: Brain },
  { id: 'cropImage',    label: 'Crop Image',    icon: Crop  },
  { id: 'extractFrame', label: 'Extract Frame', icon: Frame },
];

export function LeftSidebar() {
  const [search, setSearch] = useState("");
  const { addNode } = useWorkflowStore();
  const reactFlow = useReactFlow();

  const onDragStart = (event: React.DragEvent, nodeType: string) => {
    event.dataTransfer.setData('application/reactflow', nodeType);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleAddNode = (type: string) => {
    // Add to center of current viewport
    const viewport = reactFlow.getViewport();
    const center = {
      x: (window.innerWidth / 2 - viewport.x) / viewport.zoom,
      y: (window.innerHeight / 2 - viewport.y) / viewport.zoom,
    };
    addNode(type, center);
  };

  const filteredNodes = NODE_TYPES.filter(n => n.label.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="w-64 h-full bg-[#111111] border-r border-[#2a2a2a] flex flex-col p-4 z-10">
      <div className="mb-6 relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-500" />
        <input 
          type="text" 
          placeholder="Search nodes..." 
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-md py-2 pl-9 pr-4 text-sm text-gray-300 focus:outline-none focus:border-[#7c3aed]"
        />
      </div>
      
      <div className="text-xs font-semibold text-gray-500 mb-4 uppercase tracking-wider">
        Quick Access
      </div>

      <div className="flex flex-col gap-2 overflow-y-auto">
        {filteredNodes.map((node) => {
          const Icon = node.icon;
          return (
            <button
              key={node.id}
              draggable
              onDragStart={(e) => onDragStart(e, node.id)}
              onClick={() => handleAddNode(node.id)}
              className="flex items-center gap-3 p-3 rounded-md bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#7c3aed] transition-colors text-sm text-gray-300 text-left cursor-grab active:cursor-grabbing"
            >
              <Icon className="h-4 w-4 text-[#7c3aed]" />
              {node.label}
            </button>
          );
        })}
        {filteredNodes.length === 0 && (
          <div className="text-sm text-gray-500 text-center py-4">No nodes found</div>
        )}
      </div>
    </div>
  );
}
