import { Panel, useReactFlow } from "@xyflow/react";
import { Undo, Redo, Maximize, Download, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { graphSchema } from "@/lib/workflow/graph";
import { useWorkflowStore } from "@/store/workflowStore";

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
    const data = { ...graphSchema.parse({ nodes, edges }), name: workflowName };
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
      if (file.size > 512 * 1024) { toast.error('Workflow file exceeds 512 KB'); return; }
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const content = e.target?.result as string;
          const data = JSON.parse(content);
          if (data.nodes && data.edges) {
            useWorkflowStore.getState().importGraph(data);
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

  const btnStyle: React.CSSProperties = {
    background: 'none',
    border: 'none',
    padding: '6px',
    cursor: 'pointer',
    borderRadius: '7px',
    color: 'rgba(255,255,255,0.45)',
    display: 'flex',
    alignItems: 'center',
    transition: 'color 0.15s ease, background 0.15s ease',
  };

  const divStyle: React.CSSProperties = {
    width: '1px',
    height: '18px',
    background: 'rgba(255,255,255,0.08)',
    alignSelf: 'center',
  };

  return (
    <Panel
      position="top-center"
      className="flex gap-1 items-center"
      style={{
        background: 'rgba(15, 15, 15, 0.85)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '12px',
        padding: '5px 8px',
        boxShadow: '0 4px 24px rgba(0, 0, 0, 0.5)',
        gap: '2px',
        display: 'flex',
        alignItems: 'center',
      }}
    >
      {[
        { onClick: undo,  Icon: Undo,     title: 'Undo (Ctrl+Z)' },
        { onClick: redo,  Icon: Redo,     title: 'Redo (Ctrl+Y)' },
      ].map(({ onClick, Icon, title }, i) => (
        <button
          key={i}
          onClick={onClick}
          title={title}
          style={btnStyle}
          onMouseEnter={e => {
            (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.08)';
            (e.currentTarget as HTMLButtonElement).style.color = '#ffffff';
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLButtonElement).style.background = 'none';
            (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.45)';
          }}
        >
          <Icon className="w-4 h-4" />
        </button>
      ))}

      <div style={divStyle} />

      <button
        onClick={() => fitView({ padding: 0.1, duration: 400 })}
        title="Fit View"
        style={btnStyle}
        onMouseEnter={e => {
          (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.08)';
          (e.currentTarget as HTMLButtonElement).style.color = '#ffffff';
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLButtonElement).style.background = 'none';
          (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.45)';
        }}
      >
        <Maximize className="w-4 h-4" />
      </button>

      <div style={divStyle} />

      <button
        onClick={exportJson}
        title="Export JSON"
        style={btnStyle}
        onMouseEnter={e => {
          (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.08)';
          (e.currentTarget as HTMLButtonElement).style.color = '#ffffff';
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLButtonElement).style.background = 'none';
          (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.45)';
        }}
      >
        <Download className="w-4 h-4" />
      </button>

      <label
        title="Import JSON"
        style={{ ...btnStyle, cursor: 'pointer' }}
        onMouseEnter={e => {
          (e.currentTarget as HTMLLabelElement).style.background = 'rgba(255,255,255,0.08)';
          (e.currentTarget as HTMLLabelElement).style.color = '#ffffff';
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLLabelElement).style.background = 'none';
          (e.currentTarget as HTMLLabelElement).style.color = 'rgba(255,255,255,0.45)';
        }}
      >
        <Upload className="w-4 h-4" />
        <input type="file" accept=".json" className="hidden" onChange={importJson} />
      </label>
    </Panel>
  );
}
