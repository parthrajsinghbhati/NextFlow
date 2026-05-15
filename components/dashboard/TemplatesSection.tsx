import { Brain, FileSearch, ArrowRight, Sparkles } from "lucide-react";

const TEMPLATES = [
  {
    id: 'research-assistant',
    title: 'AI Research Assistant',
    description: 'Automatically searches, summarizes, and synthesizes information from multiple sources using LLM chains.',
    icon: Brain,
    iconBg: 'rgba(255, 255, 255, 0.08)',
    iconBorder: 'rgba(255, 255, 255, 0.12)',
    iconColor: '#ffffff',
    accent: '#ffffff',
    accentDim: 'rgba(255, 255, 255, 0.06)',
    accentBorder: 'rgba(255, 255, 255, 0.12)',
    badge: 'Text + LLM + Output',
    nodes: [
      { label: 'Topic Input', color: '#ffffff' },
      { label: 'LLM – Research', color: '#ffffff' },
      { label: 'LLM – Summarize', color: '#ffffff' },
    ],
    flow: [
      { id: 'text', type: 'text', data: { text: 'Enter research topic here...' }, position: { x: 80, y: 180 } },
      { id: 'llm-research', type: 'llm', data: { model: 'llama-3.3-70b-versatile', executionState: 'idle' }, position: { x: 400, y: 80 } },
      { id: 'llm-summarize', type: 'llm', data: { model: 'llama-3.3-70b-versatile', executionState: 'idle' }, position: { x: 740, y: 180 } },
    ],
    edges: [
      { id: 'e1', source: 'text', target: 'llm-research', sourceHandle: 'output', targetHandle: 'user_message' },
      { id: 'e2', source: 'llm-research', target: 'llm-summarize', sourceHandle: 'output', targetHandle: 'user_message' },
    ],
  },
  {
    id: 'document-qa',
    title: 'Document Q&A',
    description: 'Upload any document, ask questions, and get precise AI-generated answers from the document content.',
    icon: FileSearch,
    iconBg: 'rgba(245, 158, 11, 0.1)',
    iconBorder: 'rgba(245, 158, 11, 0.2)',
    iconColor: '#f59e0b',
    accent: '#d97706',
    accentDim: 'rgba(245, 158, 11, 0.08)',
    accentBorder: 'rgba(245, 158, 11, 0.2)',
    badge: 'Text + LLM',
    nodes: [
      { label: 'Document Context', color: '#fbbf24' },
      { label: 'Question Input', color: '#fbbf24' },
      { label: 'LLM – Answer', color: '#fbbf24' },
    ],
    flow: [
      { id: 'text-doc', type: 'text', data: { text: 'Paste your document content here...' }, position: { x: 80, y: 100 } },
      { id: 'text-q', type: 'text', data: { text: 'Ask a question about the document...' }, position: { x: 80, y: 280 } },
      { id: 'llm-answer', type: 'llm', data: { model: 'llama-3.3-70b-versatile', executionState: 'idle' }, position: { x: 440, y: 180 } },
    ],
    edges: [
      { id: 'e1', source: 'text-doc', target: 'llm-answer', sourceHandle: 'output', targetHandle: 'system_prompt' },
      { id: 'e2', source: 'text-q', target: 'llm-answer', sourceHandle: 'output', targetHandle: 'user_message' },
    ],
  },
];

interface TemplatesSectionProps {
  onUseTemplate: (template: typeof TEMPLATES[0]) => void;
}

export function TemplatesSection({ onUseTemplate }: TemplatesSectionProps) {
  return (
    <div style={{ padding: '48px 48px 0' }}>
      {/* Section Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '24px' }}>
        <div
          style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <Sparkles style={{ width: 14, height: 14, color: '#f59e0b' }} />
        </div>
        <div>
          <h2 style={{ color: '#e4e1ed', fontSize: '18px', fontWeight: 700, margin: 0, letterSpacing: '-0.01em' }}>
            Start with Templates
          </h2>
          <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: '13px', margin: 0 }}>
            Pre-built workflows ready to run in seconds
          </p>
        </div>
      </div>

      {/* Template Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px', marginBottom: '48px' }}>
        {TEMPLATES.map((tpl) => {
          const Icon = tpl.icon;
          return (
            <div
              key={tpl.id}
              style={{
                background: 'rgba(15, 15, 15, 0.7)',
                border: `1px solid rgba(255, 255, 255, 0.07)`,
                borderRadius: '16px',
                padding: '24px',
                backdropFilter: 'blur(12px)',
                transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                position: 'relative',
                overflow: 'hidden',
              }}
              onMouseEnter={e => {
                const el = e.currentTarget as HTMLDivElement;
                el.style.borderColor = `rgba(${tpl.accent === '#ffffff' ? '255,255,255' : '245,158,11'}, 0.35)`;
                el.style.boxShadow = `0 0 32px rgba(${tpl.accent === '#ffffff' ? '255,255,255' : '245,158,11'}, 0.1), 0 4px 24px rgba(0,0,0,0.3)`;
              }}
              onMouseLeave={e => {
                const el = e.currentTarget as HTMLDivElement;
                el.style.borderColor = 'rgba(255, 255, 255, 0.07)';
                el.style.boxShadow = 'none';
              }}
            >
              {/* Subtle glow bg */}
              <div
                style={{
                  position: 'absolute', top: 0, right: 0, width: '200px', height: '200px',
                  background: `radial-gradient(ellipse, ${tpl.accentDim} 0%, transparent 70%)`,
                  pointerEvents: 'none',
                }}
              />

              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                {/* Icon + title */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{ width: '40px', height: '40px', borderRadius: '11px', background: tpl.iconBg, border: `1px solid ${tpl.iconBorder}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                  >
                    <Icon style={{ width: 18, height: 18, color: tpl.iconColor }} />
                  </div>
                  <div>
                    <h3 style={{ color: '#e4e1ed', fontWeight: 700, fontSize: '15px', margin: 0, letterSpacing: '-0.01em' }}>
                      {tpl.title}
                    </h3>
                    <span
                      style={{
                        fontSize: '10px', fontWeight: 600,
                        color: tpl.iconColor,
                        background: tpl.iconBg,
                        border: `1px solid ${tpl.iconBorder}`,
                        borderRadius: '999px',
                        padding: '1px 8px',
                        letterSpacing: '0.05em',
                        display: 'inline-block',
                        marginTop: '4px',
                      }}
                    >
                      {tpl.badge}
                    </span>
                  </div>
                </div>
              </div>

              <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: '13px', lineHeight: 1.7, margin: 0 }}>
                {tpl.description}
              </p>

              {/* Node flow preview */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {tpl.nodes.map((node, ni) => (
                  <div key={ni} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div
                      style={{
                        padding: '4px 10px', borderRadius: '6px',
                        background: `rgba(${tpl.accent === '#ffffff' ? '255,255,255' : '245,158,11'}, 0.08)`,
                        border: `1px solid rgba(${tpl.accent === '#ffffff' ? '255,255,255' : '245,158,11'}, 0.2)`,
                        fontSize: '11px', fontWeight: 500, color: '#ffffff',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {node.label}
                    </div>
                    {ni < tpl.nodes.length - 1 && (
                      <ArrowRight style={{ width: 12, height: 12, color: 'rgba(255,255,255,0.2)', flexShrink: 0 }} />
                    )}
                  </div>
                ))}
              </div>

              {/* Use Template button */}
              <button
                onClick={() => onUseTemplate(tpl)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  padding: '10px',
                  background: `linear-gradient(135deg, ${tpl.accent}, ${tpl.accent}bb)`,
                  color: 'white',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'opacity 0.15s ease, transform 0.1s ease, box-shadow 0.15s ease',
                  width: '100%',
                  position: 'relative',
                  zIndex: 1,
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLButtonElement).style.opacity = '0.9';
                  (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-1px)';
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = `0 8px 20px rgba(0,0,0,0.3)`;
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLButtonElement).style.opacity = '1';
                  (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)';
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = 'none';
                }}
              >
                <Icon style={{ width: 14, height: 14 }} />
                Use Template
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export { TEMPLATES };
