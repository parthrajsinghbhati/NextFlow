"use client";
import {useEffect,useRef,useState,useCallback,useMemo} from 'react';
import {useShallow} from 'zustand/react/shallow';
import {LeftSidebar} from '@/components/sidebar/LeftSidebar';
import {RightSidebar} from '@/components/sidebar/RightSidebar';
import {WorkflowCanvas} from '@/components/canvas/WorkflowCanvas';
import {ReactFlowProvider} from '@xyflow/react';
import {useWorkflowStore} from '@/store/workflowStore';
import {graphSchema} from '@/lib/workflow/graph';
import {responseError} from '@/lib/runClient';
import {createSaveQueue} from '@/lib/drafts';
import {Loader2} from 'lucide-react';
import {WorkflowHeader} from './WorkflowHeader';
import {useRouter,useParams} from 'next/navigation';
import {useClerk} from '@clerk/nextjs';
import toast from 'react-hot-toast';

export default function WorkflowPage() {
  const {nodes,edges,isRunning,runError,runWorkflow,cancelRun}=useWorkflowStore(useShallow(s=>({nodes:s.nodes,edges:s.edges,isRunning:s.isRunning,runError:s.runError,runWorkflow:s.runWorkflow,cancelRun:s.cancelRun})));
  const [loading,setLoading]=useState(true),[loadedId,setLoadedId]=useState('');
  const [workflowName,setWorkflowName]=useState('Untitled Workflow');
  const [isEditingName,setIsEditingName]=useState(false),[isSaving,setIsSaving]=useState(false);
  const [lastSaved,setLastSaved]=useState<Date|null>(null),[savedPayload,setSavedPayload]=useState('');
  const revision=useRef(0),saveQueue=useRef(createSaveQueue()),nameRef=useRef(workflowName),failedPayload=useRef<string|null>(null);
  useEffect(()=>{nameRef.current=workflowName;},[workflowName]);
  const router=useRouter(),params=useParams(),workflowId=params.id as string;
  const {signOut}=useClerk();
  const payload=useMemo(()=>{
    const graph=graphSchema.safeParse({nodes,edges});
    return graph.success?JSON.stringify({name:workflowName,...graph.data}):null;
  },[nodes,edges,workflowName]);
  const dirty=loadedId===workflowId&&(payload===null||payload!==savedPayload);
  const ready=useRef(false);
  useEffect(()=>{ready.current=!loading&&loadedId===workflowId;},[loading,loadedId,workflowId]);

  useEffect(()=>{
    const controller=new AbortController();let disposed=false;
    setLoading(true);setLoadedId('');setLastSaved(null);
    const store=useWorkflowStore.getState();store.setWorkflowId(workflowId);
    const load=async()=>{
      try {
        if(workflowId==='new') {
          const created=await fetch('/api/workflows',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Untitled Workflow'}),signal:controller.signal});
          if(!created.ok)throw new Error(await responseError(created));
          const data=await created.json();if(!disposed)router.replace(`/workflow/${data.id}`);return;
        }
        const response=await fetch(`/api/workflows/${workflowId}`,{signal:controller.signal,cache:'no-store'});
        if(!response.ok)throw new Error(await responseError(response));
        const data=await response.json();if(disposed)return;
        const graph=graphSchema.parse({nodes:data.nodes||[],edges:data.edges||[]});
        store.setNodesAndEdges(graph.nodes,graph.edges);setWorkflowName(data.name);revision.current=data.revision;
        setSavedPayload(JSON.stringify({name:data.name,...graph}));setLoadedId(workflowId);setLoading(false);
        // Reconnect after reload, including jobs started in another browser tab.
        const history=await fetch(`/api/history?workflowId=${workflowId}`,{signal:controller.signal});
        if(history.ok&&!disposed){const {items}=await history.json();const active=items.find((r:{status:string})=>['pending','running'].includes(r.status));if(active&&!disposed)void useWorkflowStore.getState().resumeRun(active.id);}
      }catch(error){if(!disposed){toast.error(error instanceof Error?error.message:'Failed to load workflow');router.push('/');}}
    };
    void load();return()=>{disposed=true;controller.abort();};
  },[workflowId,router]);

  const handleSave=useCallback(():Promise<boolean>=>saveQueue.current(async()=>{
    if(!ready.current||useWorkflowStore.getState().workflowId!==workflowId)return false;
      setIsSaving(true);
      let submitted: string | null = null;
      try {
        const state=useWorkflowStore.getState();
        const graph=graphSchema.parse({nodes:state.nodes,edges:state.edges});
        submitted=JSON.stringify({name:nameRef.current,...graph});
        const response=await fetch(`/api/workflows/${workflowId}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...JSON.parse(submitted),revision:revision.current})});
        if(!response.ok)throw new Error(await responseError(response));
        const data=await response.json();
        if(useWorkflowStore.getState().workflowId!==workflowId)return false;
        failedPayload.current=null;revision.current=data.revision;setSavedPayload(submitted);setLastSaved(new Date());return true;
      }catch(error){failedPayload.current=submitted;toast.error(error instanceof Error?error.message:'Save failed');return false;}
      finally{if(useWorkflowStore.getState().workflowId===workflowId)setIsSaving(false);}
  }),[workflowId]);

  useEffect(()=>{
    if(!dirty||!payload||isSaving||isRunning||failedPayload.current===payload)return;
    const timer=setTimeout(()=>{void handleSave();},1500);return()=>clearTimeout(timer);
  },[dirty,payload,isSaving,isRunning,handleSave]);
  useEffect(()=>{
    const beforeUnload=(event:BeforeUnloadEvent)=>{if(dirty){event.preventDefault();event.returnValue='';}};
    window.addEventListener('beforeunload',beforeUnload);return()=>window.removeEventListener('beforeunload',beforeUnload);
  },[dirty]);
  const handleBack=useCallback(async()=>{if(!dirty||await handleSave())router.push('/');},[dirty,handleSave,router]);
  const handleRun=useCallback(async()=>{await runWorkflow('full');},[runWorkflow]);
  const handleSignOut=useCallback(async()=>{if(dirty&&!await handleSave())return;await signOut();router.push('/sign-in');},[dirty,handleSave,signOut,router]);
  const handleDelete=useCallback(async()=>{
    if(!confirm('Delete this workflow and its run history?'))return;
    try{const response=await fetch(`/api/workflows/${workflowId}`,{method:'DELETE'});if(!response.ok)throw new Error(await responseError(response));router.push('/');}
    catch(error){toast.error(error instanceof Error?error.message:'Delete failed');}
  },[workflowId,router]);
  if (loading || loadedId !== workflowId) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#0a0a0a] text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#ca8a04]" />
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <div className="flex flex-col h-screen w-full bg-[#0a0a0a] text-gray-400 overflow-hidden">

        <WorkflowHeader
          workflowName={workflowName}
          isEditingName={isEditingName}
          isSaving={isSaving}
          isRunning={isRunning}
          lastSaved={lastSaved}
          setWorkflowName={setWorkflowName}
          setIsEditingName={setIsEditingName}
          handleBack={handleBack}
          handleSave={handleSave}
          handleRun={handleRun}
          handleDelete={handleDelete}
          handleSignOut={handleSignOut}
          dirty={dirty}
          handleCancel={() => { void cancelRun(); }}
        />


        {runError && <div role="alert" className="px-4 py-2 text-sm text-red-300 bg-red-950">{runError}</div>}
        <div className="flex flex-1 overflow-hidden relative">
          <LeftSidebar />
          <WorkflowCanvas workflowName={workflowName} isRunning={isRunning} />
          <RightSidebar />
        </div>
      </div>
    </ReactFlowProvider>
  );
}
