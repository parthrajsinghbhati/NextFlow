import { Loader2 } from 'lucide-react';

export function WorkflowLoading({ message = 'Opening workflow…' }: { message?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex h-screen w-full flex-col bg-[#0a0a0a] text-gray-300">
      <div className="h-14 shrink-0 border-b border-white/10 bg-[#0e0e16]" />
      <div className="flex flex-1">
        <div aria-hidden="true" className="hidden w-60 border-r border-white/10 bg-[#111] md:block" />
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <Loader2 aria-hidden="true" className="h-7 w-7 animate-spin text-amber-500" />
          <p className="text-sm">{message}</p>
        </div>
      </div>
    </div>
  );
}
