import { Search, ChevronDown, LayoutGrid, LogOut } from "lucide-react";
import { useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

export function TabsSection() {
  const { signOut } = useClerk();
  const router = useRouter();

  return (
    <div className="bg-[#111111] border-b border-[#2a2a2a] px-16 py-4 flex items-center justify-between">
      <div className="flex gap-2">
        <button className="px-4 py-2 rounded-full bg-white text-black text-sm font-medium">Projects</button>
      </div>
      <div className="flex items-center gap-4">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input 
            type="text" 
            placeholder="Search..." 
            className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-full pl-9 pr-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-gray-500 w-64"
          />
        </div>
        <button className="flex items-center gap-2 text-sm text-gray-400 hover:text-white">
          Last viewed <ChevronDown className="w-4 h-4" />
        </button>
        <button className="p-2 text-gray-400 hover:text-white rounded-md hover:bg-[#1a1a1a]">
          <LayoutGrid className="w-5 h-5" />
        </button>
        <button
          onClick={async () => { await signOut(); router.push('/sign-in'); }}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-400 hover:text-red-400 hover:bg-[#1a1a1a] rounded-md transition-colors border border-[#2a2a2a] hover:border-red-900/30"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </div>
    </div>
  );
}
