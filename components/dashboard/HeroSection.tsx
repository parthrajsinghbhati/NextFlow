import { Workflow } from "lucide-react";

export function HeroSection({ onCreateWorkflow }: { onCreateWorkflow: () => void }) {
  return (
    <div className="w-full h-[400px] bg-gradient-to-br from-[#1a1a1a] to-[#0a0a0a] flex items-center justify-between px-16 relative overflow-hidden">
      {/* Left Content */}
      <div className="max-w-xl z-10 space-y-6">
        <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-600/20">
          <Workflow className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-5xl font-bold tracking-tight">Node Editor</h1>
        <p className="text-gray-400 text-lg leading-relaxed">
          Nodes is the most powerful way to operate NextFlow. Connect every tool and model into complex automated pipelines.
        </p>
        <button 
          onClick={onCreateWorkflow}
          className="bg-white text-black px-8 py-3 rounded-full font-semibold hover:bg-gray-100 transition-colors flex items-center gap-2"
        >
          New Workflow <span className="text-xl">→</span>
        </button>
      </div>

      {/* Right Floating Nodes (Decorative) */}
      <div className="hidden lg:block relative w-[500px] h-full">
        <div className="absolute top-20 right-20 w-64 p-4 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-2xl rotate-3 opacity-80">
          <div className="flex justify-between items-center mb-4">
            <span className="text-xs font-semibold text-gray-400 uppercase">Upload Image</span>
          </div>
          <div className="w-full h-8 bg-[#111111] rounded border border-[#2a2a2a]"></div>
        </div>
        <div className="absolute top-48 right-40 w-64 p-4 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-2xl -rotate-6 opacity-80">
          <div className="flex justify-between items-center mb-4">
            <span className="text-xs font-semibold text-gray-400 uppercase">Crop Image</span>
          </div>
          <div className="w-full h-8 bg-[#111111] rounded border border-[#2a2a2a]"></div>
        </div>
        <div className="absolute top-32 right-[-20px] w-64 p-4 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-2xl rotate-12 opacity-80">
          <div className="flex justify-between items-center mb-4">
            <span className="text-xs font-semibold text-gray-400 uppercase">LLM</span>
          </div>
          <div className="w-full h-20 bg-[#111111] rounded border border-[#2a2a2a]"></div>
        </div>
      </div>
    </div>
  );
}
