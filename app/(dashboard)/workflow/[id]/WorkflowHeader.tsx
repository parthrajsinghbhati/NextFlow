import { ArrowLeft, CheckCircle2, Loader2, Save, Play, Trash2, LogOut } from "lucide-react";

interface WorkflowHeaderProps {
  workflowName: string;
  isEditingName: boolean;
  isSaving: boolean;
  isRunning: boolean;
  lastSaved: Date | null;
  setWorkflowName: (name: string) => void;
  setIsEditingName: (val: boolean) => void;
  handleBack: () => void;
  handleSave: () => void;
  handleRun: () => void;
  handleDelete: () => void;
  handleSignOut: () => void;
}

export function WorkflowHeader({
  workflowName,
  isEditingName,
  isSaving,
  isRunning,
  lastSaved,
  setWorkflowName,
  setIsEditingName,
  handleBack,
  handleSave,
  handleRun,
  handleDelete,
  handleSignOut,
}: WorkflowHeaderProps) {
  return (
    <div className="flex items-center justify-between px-4 h-14 bg-[#111111] border-b border-[#2a2a2a]">
      <div className="flex items-center gap-4">
        <button 
          onClick={handleBack}
          className="text-gray-400 hover:text-white transition-colors"
          title="Save & go back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        {isEditingName ? (
          <input
            type="text"
            value={workflowName}
            onChange={(e) => setWorkflowName(e.target.value)}
            onBlur={() => {
              setIsEditingName(false);
              handleSave();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setIsEditingName(false);
                handleSave();
              }
            }}
            className="bg-[#1a1a1a] text-white font-semibold text-sm border border-[#2a2a2a] rounded px-2 py-1 outline-none"
            autoFocus
          />
        ) : (
          <h2 
            className="text-white font-semibold cursor-pointer hover:bg-[#1a1a1a] px-2 py-1 rounded transition-colors"
            onClick={() => setIsEditingName(true)}
          >
            {workflowName}
          </h2>
        )}
      </div>
      <div className="flex items-center gap-2">
        {lastSaved && !isSaving && (
          <span className="flex items-center gap-1 text-xs text-gray-500">
            <CheckCircle2 className="w-3 h-3 text-green-500" />
            Saved {lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
        <button 
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 bg-[#1a1a1a] hover:bg-[#2a2a2a] text-white px-3 py-1.5 rounded-md text-sm font-medium transition-colors border border-[#2a2a2a] disabled:opacity-50"
        >
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {isSaving ? 'Saving…' : 'Save'}
        </button>
        <button 
          onClick={handleRun}
          disabled={isRunning}
          className="flex items-center gap-2 bg-[#ca8a04] hover:bg-[#a16207] text-white px-4 py-1.5 rounded-md text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isRunning ? 'Running…' : 'Run'}
        </button>
        <div className="w-px h-6 bg-[#2a2a2a] mx-1" />
        <button 
          onClick={handleDelete}
          className="p-1.5 text-gray-500 hover:text-red-500 hover:bg-red-500/10 rounded-md transition-all"
          title="Delete Workflow"
        >
          <Trash2 className="w-4 h-4" />
        </button>
        <div className="w-px h-6 bg-[#2a2a2a] mx-1" />
        <button
          onClick={handleSignOut}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-400 hover:text-red-400 hover:bg-[#1a1a1a] rounded-md transition-colors border border-transparent hover:border-red-900/30"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:block">Sign out</span>
        </button>
      </div>
    </div>
  );
}
