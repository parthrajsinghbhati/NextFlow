import { Search, Type, Image, Video, Brain, Crop, Frame } from "lucide-react";

export function LeftSidebar() {
  return (
    <div className="w-64 h-full bg-[#111111] border-r border-[#2a2a2a] flex flex-col p-4">
      <div className="mb-6 relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-500" />
        <input 
          type="text" 
          placeholder="Search nodes..." 
          className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-md py-2 pl-9 pr-4 text-sm text-gray-300 focus:outline-none focus:border-[#7c3aed]"
        />
      </div>
      
      <div className="text-xs font-semibold text-gray-500 mb-4 uppercase tracking-wider">
        Quick Access
      </div>

      <div className="flex flex-col gap-2">
        <button className="flex items-center gap-3 p-3 rounded-md bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#7c3aed] transition-colors text-sm text-gray-300 text-left">
          <Type className="h-4 w-4 text-[#7c3aed]" />
          Text
        </button>
        <button className="flex items-center gap-3 p-3 rounded-md bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#7c3aed] transition-colors text-sm text-gray-300 text-left">
          <Image className="h-4 w-4 text-[#7c3aed]" />
          Upload Image
        </button>
        <button className="flex items-center gap-3 p-3 rounded-md bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#7c3aed] transition-colors text-sm text-gray-300 text-left">
          <Video className="h-4 w-4 text-[#7c3aed]" />
          Upload Video
        </button>
        <button className="flex items-center gap-3 p-3 rounded-md bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#7c3aed] transition-colors text-sm text-gray-300 text-left">
          <Brain className="h-4 w-4 text-[#7c3aed]" />
          LLM
        </button>
        <button className="flex items-center gap-3 p-3 rounded-md bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#7c3aed] transition-colors text-sm text-gray-300 text-left">
          <Crop className="h-4 w-4 text-[#7c3aed]" />
          Crop Image
        </button>
        <button className="flex items-center gap-3 p-3 rounded-md bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#7c3aed] transition-colors text-sm text-gray-300 text-left">
          <Frame className="h-4 w-4 text-[#7c3aed]" />
          Extract Frame
        </button>
      </div>
    </div>
  );
}
