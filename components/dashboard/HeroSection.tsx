import { Workflow, Sparkles, Zap, ArrowRight } from "lucide-react";

export function HeroSection({ onCreateWorkflow }: { onCreateWorkflow: () => void }) {
  return (
    <div
      className="w-full relative overflow-hidden"
      style={{
        minHeight: '380px',
        background: 'linear-gradient(135deg, #050505 0%, #0f0f0f 60%, #050505 100%)',
      }}
    >
      {/* Radial glow */}
      <div
        style={{
          position: 'absolute', top: '50%', left: '30%', transform: 'translate(-50%, -50%)',
          width: '600px', height: '400px',
          background: 'radial-gradient(ellipse, rgba(255,255,255, 0.06) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute', top: '30%', right: '15%',
          width: '400px', height: '300px',
          background: 'radial-gradient(ellipse, rgba(255, 255, 255, 0.03) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Content */}
      <div className="relative z-10 flex items-center justify-between px-12 py-16">
        {/* Left */}
        <div style={{ maxWidth: '520px', zIndex: 10 }}>
          {/* Badge */}
          <div
            className="inline-flex items-center gap-2 mb-6 px-3 py-1.5 rounded-full text-xs font-semibold"
            style={{
              background: 'rgba(255,255,255, 0.08)',
              border: '1px solid rgba(255,255,255, 0.15)',
              color: '#ffffff',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
            }}
          >
            <Sparkles style={{ width: 12, height: 12 }} />
            AI Workflow Builder
          </div>

          <h1
            style={{
              fontSize: '48px',
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: '-0.02em',
              color: '#f1f5f9',
              marginBottom: '16px',
            }}
          >
            Build AI
            <span
              style={{
                background: 'linear-gradient(135deg, #ffffff, #a1a1aa)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
                display: 'block',
              }}
            >
              Workflows
            </span>
          </h1>

          <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '16px', lineHeight: 1.7, marginBottom: '32px', maxWidth: '420px' }}>
            Connect every tool and model into complex automated pipelines. No code required.
          </p>

          <button
            onClick={onCreateWorkflow}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '8px',
              background: 'white',
              color: '#0a0a0a',
              padding: '12px 28px',
              borderRadius: '999px',
              fontSize: '14px',
              fontWeight: 700,
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 4px 24px rgba(0,0,0,0.3)',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
              letterSpacing: '-0.01em',
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-2px)';
              (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 8px 32px rgba(0,0,0,0.4)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLButtonElement).style.transform = '';
              (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 4px 24px rgba(0,0,0,0.3)';
            }}
          >
            New Workflow
            <ArrowRight style={{ width: 16, height: 16 }} />
          </button>
        </div>

        {/* Right: Decorative nodes */}
        <div className="hidden lg:block relative" style={{ width: '460px', height: '280px' }}>
          {/* Node 1 */}
          <div
            className="absolute"
            style={{
              top: '20px', right: '80px', width: '200px',
              background: 'rgba(20, 20, 43, 0.85)',
              border: '1px solid rgba(37,99,235, 0.35)',
              borderRadius: '14px',
              padding: '14px',
              backdropFilter: 'blur(12px)',
              boxShadow: '0 0 24px rgba(37,99,235, 0.15)',
              transform: 'rotate(3deg)',
              opacity: 0.85,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <div style={{ width: '22px', height: '22px', borderRadius: '7px', background: 'rgba(96,165,250,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(96,165,250,0.2)' }}>
                <Zap style={{ width: 11, height: 11, color: '#60a5fa' }} />
              </div>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#60a5fa', letterSpacing: '0.1em', textTransform: 'uppercase' }}>LLM</span>
            </div>
            <div style={{ height: '8px', background: 'rgba(255,255,255,0.06)', borderRadius: '4px', marginBottom: '6px' }} />
            <div style={{ height: '8px', background: 'rgba(255,255,255,0.04)', borderRadius: '4px', width: '70%' }} />
          </div>

          {/* Node 2 */}
          <div
            className="absolute"
            style={{
              top: '120px', right: '20px', width: '190px',
              background: 'rgba(20, 20, 43, 0.85)',
              border: '1px solid rgba(52, 211, 153, 0.3)',
              borderRadius: '14px',
              padding: '14px',
              backdropFilter: 'blur(12px)',
              boxShadow: '0 0 20px rgba(52, 211, 153, 0.1)',
              transform: 'rotate(-4deg)',
              opacity: 0.8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <div style={{ width: '22px', height: '22px', borderRadius: '7px', background: 'rgba(52,211,153,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(52,211,153,0.2)' }}>
                <Workflow style={{ width: 11, height: 11, color: '#34d399' }} />
              </div>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#34d399', letterSpacing: '0.1em', textTransform: 'uppercase' }}>Upload Image</span>
            </div>
            <div style={{ height: '50px', background: 'rgba(255,255,255,0.03)', borderRadius: '7px', border: '1px dashed rgba(255,255,255,0.08)' }} />
          </div>

          {/* Node 3 */}
          <div
            className="absolute"
            style={{
              top: '60px', right: '250px', width: '180px',
              background: 'rgba(20, 20, 43, 0.7)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              borderRadius: '14px',
              padding: '14px',
              backdropFilter: 'blur(12px)',
              boxShadow: '0 0 18px rgba(245, 158, 11, 0.08)',
              transform: 'rotate(-2deg)',
              opacity: 0.75,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <div style={{ width: '22px', height: '22px', borderRadius: '7px', background: 'rgba(245,158,11,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(245,158,11,0.2)' }}>
                <Sparkles style={{ width: 11, height: 11, color: '#f59e0b' }} />
              </div>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#f59e0b', letterSpacing: '0.1em', textTransform: 'uppercase' }}>Text</span>
            </div>
            <div style={{ height: '8px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', marginBottom: '6px' }} />
            <div style={{ height: '8px', background: 'rgba(255,255,255,0.03)', borderRadius: '4px', width: '60%' }} />
          </div>
        </div>
      </div>
    </div>
  );
}
