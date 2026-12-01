import { ArrowLeft, CheckCircle2, Loader2, Save, Zap, Trash2, LogOut } from "lucide-react";

interface WorkflowHeaderProps {
  workflowName: string;
  isEditingName: boolean;
  isSaving: boolean;
  isRunning: boolean;
  lastSaved: Date | null;
  setWorkflowName: (name: string) => void;
  setIsEditingName: (val: boolean) => void;
  handleBack: () => void;
  handleSave: () => Promise<boolean>;
  dirty: boolean;
  handleCancel: () => void;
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
  dirty, handleCancel,
}: WorkflowHeaderProps) {

  const handleSaveAndRun = async () => {
    if (!dirty || await handleSave()) await handleRun();
  };

  return (
    <div
      className="nf-workflow-header flex items-center justify-between px-4 min-h-14 flex-shrink-0"
      style={{
        background: 'rgba(14, 14, 22, 0.95)',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        borderBottom: '1px solid rgba(255, 255, 255, 0.07)',
        zIndex: 20,
      }}
    >
      {/* Left: Back + Title */}
      <div className="flex items-center gap-3">
        <button
          onClick={handleBack}
          aria-label="Save and return to workflows"
          title="Save & go back"
          className="nf-btn-icon"
          style={{ padding: '6px' }}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        {isEditingName ? (
          <input
            type="text"
            value={workflowName}
            onChange={(e) => setWorkflowName(e.target.value)}
            onBlur={() => { setIsEditingName(false); handleSave(); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { setIsEditingName(false); handleSave(); }
            }}
            className="nf-input font-semibold text-sm"
            style={{ minWidth: '100px', maxWidth: '30vw', color: '#e4e1ed' }}
            autoFocus
          />
        ) : (
          <button
            type="button"
            className="font-semibold text-sm cursor-pointer px-2 py-1 rounded-lg transition-colors"
            style={{ color: '#e4e1ed' }}
            onClick={() => setIsEditingName(true)}
            title="Click to rename"
          >
            {workflowName}
          </button>
        )}
      </div>

      {/* Center: Save status */}
      <div className="absolute left-1/2 -translate-x-1/2 hidden xl:block">
        {lastSaved && !isSaving && !dirty && (
          <span
            className="flex items-center gap-1.5 text-xs px-3 py-1 rounded-full"
            style={{
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.2)',
              color: '#34d399',
            }}
          >
            <CheckCircle2 className="w-3 h-3" />
            Saved {lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>

      {dirty && <span role="status" className="hidden md:inline text-xs text-amber-300">Unsaved changes</span>}
      {/* Right: Actions */}
      <div className="flex items-center gap-2">
        {isRunning && <button onClick={handleCancel} className="nf-btn-ghost">Cancel run</button>}
        <button
          onClick={handleSave}
          disabled={isSaving || isRunning}
          className="nf-btn-ghost text-sm"
          style={{ padding: '6px 14px' }}
        >
          {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {isSaving ? 'Saving…' : 'Save'}
        </button>

        {/* Premium Save & Run button */}
        <button
          onClick={handleSaveAndRun}
          disabled={isRunning || isSaving}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '0 4px 0 16px',
            height: '36px',
            borderRadius: '10px',
            border: 'none',
            cursor: isRunning || isSaving ? 'not-allowed' : 'pointer',
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
            fontWeight: 700,
            letterSpacing: '-0.01em',
            background: isRunning
              ? 'rgba(255,255,255,0.05)'
              : 'linear-gradient(135deg, #222 0%, #000 100%)',
            color: isRunning ? 'rgba(255,255,255,0.3)' : 'white',
            boxShadow: isRunning ? 'none' : '0 0 0 1px rgba(255,255,255,0.1), 0 4px 16px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)',
            transition: 'all 0.15s ease',
            position: 'relative',
            overflow: 'hidden',
          }}
          onMouseEnter={e => {
            if (!isRunning && !isSaving) {
              const el = e.currentTarget as HTMLButtonElement;
              el.style.boxShadow = '0 0 0 1px rgba(255,255,255,0.2), 0 8px 24px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.15)';
              el.style.transform = 'translateY(-1px)';
            }
          }}
          onMouseLeave={e => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.boxShadow = isRunning ? 'none' : '0 0 0 1px rgba(255,255,255,0.1), 0 4px 16px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)';
            el.style.transform = 'translateY(0)';
          }}
        >
          {/* Animated shimmer strip when running */}
          {isRunning && (
            <span
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.1) 50%, transparent 100%)',
                animation: 'shimmer 1.5s ease infinite',
                backgroundSize: '200% 100%',
              }}
            />
          )}

          <span style={{ position: 'relative', zIndex: 1 }}>
            {isRunning ? 'Running…' : 'Run Workflow'}
          </span>

          {/* Right icon pill */}
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '7px',
              background: isRunning ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.15)',
              marginLeft: '4px',
              position: 'relative',
              zIndex: 1,
              flexShrink: 0,
            }}
          >
            {isRunning
              ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 1s linear infinite' }} />
              : <Zap style={{ width: 13, height: 13, fill: 'currentColor' }} />
            }
          </span>
        </button>

        <div style={{ width: '1px', height: '22px', background: 'rgba(255,255,255,0.08)' }} />

        <button
          disabled={isRunning}
          onClick={handleDelete}
          className="nf-btn-icon"
          title="Delete Workflow"
          style={{ padding: '6px' }}
          onMouseEnter={e => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.borderColor = 'rgba(239,68,68,0.4)';
            el.style.color = '#f87171';
            el.style.background = 'rgba(239,68,68,0.08)';
          }}
          onMouseLeave={e => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.borderColor = '';
            el.style.color = '';
            el.style.background = '';
          }}
        >
          <Trash2 className="w-4 h-4" />
        </button>

        <button
          onClick={handleSignOut}
          className="nf-btn-ghost text-sm hidden sm:flex"
          style={{ padding: '6px 12px' }}
          onMouseEnter={e => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.borderColor = 'rgba(239,68,68,0.4)';
            el.style.color = '#f87171';
            el.style.background = 'rgba(239,68,68,0.08)';
          }}
          onMouseLeave={e => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.borderColor = '';
            el.style.color = '';
            el.style.background = '';
          }}
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );
}
