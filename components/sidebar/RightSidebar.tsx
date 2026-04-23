export function RightSidebar() {
  return (
    <div className="w-64 h-full bg-[#111111] border-l border-[#2a2a2a] p-4 flex flex-col">
      <h2 className="text-sm font-semibold text-gray-300 mb-6 uppercase tracking-wider">
        Workflow History
      </h2>
      <div className="flex-1 flex items-center justify-center">
        <p className="text-gray-500 text-sm">No runs yet</p>
      </div>
    </div>
  );
}
