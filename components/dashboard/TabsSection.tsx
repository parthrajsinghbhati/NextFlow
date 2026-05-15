import { Search, ChevronDown, LayoutGrid, LogOut } from "lucide-react";
import { useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

interface TabsSectionProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
}

export function TabsSection({ searchQuery = '', onSearchChange }: TabsSectionProps) {
  const { signOut } = useClerk();
  const router = useRouter();

  return (
    <div
      style={{
        background: 'rgba(19, 19, 27, 0.85)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
        padding: '12px 48px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 20,
      }}
    >
      {/* Left: Tabs */}
      <div style={{ display: 'flex', gap: '6px' }}>
        <button
          style={{
            padding: '6px 16px',
            borderRadius: '999px',
            background: 'white',
            color: '#0a0a0a',
            fontSize: '13px',
            fontWeight: 600,
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Projects
        </button>
      </div>

      {/* Right: Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* Search */}
        <div style={{ position: 'relative' }}>
          <Search
            style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', width: '14px', height: '14px', color: 'rgba(255,255,255,0.3)' }}
          />
          <input
            type="text"
            placeholder="Search workflows..."
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            style={{
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '999px',
              padding: '7px 16px 7px 36px',
              fontSize: '13px',
              color: '#e4e1ed',
              outline: 'none',
              width: '240px',
              fontFamily: 'Inter, sans-serif',
              transition: 'border-color 0.2s ease',
            }}
            onFocus={e => {
              (e.currentTarget as HTMLInputElement).style.borderColor = 'rgba(37,99,235,0.5)';
              (e.currentTarget as HTMLInputElement).style.boxShadow = '0 0 0 3px rgba(37,99,235,0.1)';
            }}
            onBlur={e => {
              (e.currentTarget as HTMLInputElement).style.borderColor = 'rgba(255,255,255,0.08)';
              (e.currentTarget as HTMLInputElement).style.boxShadow = 'none';
            }}
          />
        </div>

        {/* Sort */}
        <button
          style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: '13px', color: 'rgba(255,255,255,0.4)',
            transition: 'color 0.15s ease',
            fontFamily: 'Inter, sans-serif',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = '#e4e1ed'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.4)'; }}
        >
          Last viewed <ChevronDown style={{ width: 14, height: 14 }} />
        </button>

        {/* Grid view */}
        <button
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '7px',
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '8px',
            cursor: 'pointer',
            color: 'rgba(255,255,255,0.4)',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLButtonElement).style.background = 'rgba(37,99,235,0.1)';
            (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(37,99,235,0.3)';
            (e.currentTarget as HTMLButtonElement).style.color = '#60a5fa';
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.05)';
            (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(255,255,255,0.08)';
            (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.4)';
          }}
        >
          <LayoutGrid style={{ width: 15, height: 15 }} />
        </button>

        {/* Sign out */}
        <button
          onClick={async () => { await signOut(); router.push('/sign-in'); }}
          style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            padding: '7px 14px',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '13px',
            color: 'rgba(255,255,255,0.4)',
            fontFamily: 'Inter, sans-serif',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={e => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.background = 'rgba(239,68,68,0.08)';
            el.style.borderColor = 'rgba(239,68,68,0.3)';
            el.style.color = '#f87171';
          }}
          onMouseLeave={e => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.background = 'rgba(255,255,255,0.04)';
            el.style.borderColor = 'rgba(255,255,255,0.08)';
            el.style.color = 'rgba(255,255,255,0.4)';
          }}
        >
          <LogOut style={{ width: 14, height: 14 }} />
          Sign out
        </button>
      </div>
    </div>
  );
}
