import { LeftSidebar } from "@/components/sidebar/LeftSidebar";
import { RightSidebar } from "@/components/sidebar/RightSidebar";
import { WorkflowCanvas } from "@/components/canvas/WorkflowCanvas";

export default function WorkflowPage() {
  return (
    <div className="flex h-screen w-full bg-[#0a0a0a] text-gray-400 overflow-hidden">
      <LeftSidebar />
      <WorkflowCanvas />
      <RightSidebar />
    </div>
  );
}
