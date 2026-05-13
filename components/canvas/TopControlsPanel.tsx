import { Panel, useReactFlow } from "@xyflow/react";
import { Undo, Redo, Maximize, Download, Upload } from "lucide-react";
import toast from "react-hot-toast";

interface TopControlsPanelProps {
  workflowName: string;
  nodes: any[];
  edges: any[];
  undo: () => void;
  redo: () => void;
  setNodesAndEdges: (nodes: any[], edges: any[]) => void;
}

export function TopControlsPanel({ workflowName, nodes, edges, undo, redo, setNodesAndEdges }: TopControlsPanelProps) {
  const { fitView } = useReactFlow();

  const exportJson = () => {
    const data = { nodes, edges, name: workflowName };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workflowName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Workflow exported');
  };

  const importJson = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const content = e.target?.result as string;
          const data = JSON.parse(content);
          if (data.nodes && data.edges) {
            setNodesAndEdges(data.nodes, data.edges);
            toast.success('Workflow imported');
          }
        } catch (err) {
          console.error("Failed to parse JSON", err);
          toast.error('Failed to import workflow');
        }
      };
      reader.readAsText(file);
    }
  };

  return (
    <Panel position="top-center" className="bg-[#1a1a1a] border border-[#2a2a2a] p-2 rounded-lg flex gap-2 shadow-lg z-10">
      <button onClick={undo} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Undo">
        <Undo className="w-4 h-4" />
      </button>
      <button onClick={redo} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Redo">
        <Redo className="w-4 h-4" />
      </button>
      <div className="w-px h-6 bg-[#333] self-center mx-1" />
      <button onClick={() => fitView({ padding: 0.1, duration: 400 })} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Fit View">
        <Maximize className="w-4 h-4" />
      </button>
      <div className="w-px h-6 bg-[#333] self-center mx-1" />
      <button onClick={exportJson} className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors" title="Export JSON">
        <Download className="w-4 h-4" />
      </button>
      <label className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded transition-colors cursor-pointer" title="Import JSON">
        <Upload className="w-4 h-4" />
        <input type="file" accept=".json" className="hidden" onChange={importJson} />
      </label>
    </Panel>
  );
}
