import {create} from 'zustand';
import {applyNodeChanges,applyEdgeChanges,addEdge as rfAddEdge,type Edge} from '@xyflow/react';
import {v4 as uuidv4} from 'uuid';
import {graphSchema,nodeTypes,executionGraphKey} from '../lib/workflow/graph';
import {observeRun,responseError,submitRun,cancelRunRequest} from '../lib/runClient';
import {executionScope} from '../lib/workflow/engine';
import {errorMessage} from '../lib/errors';
import type {AppNode,Snapshot,WorkflowState} from './types';

let observation:AbortController|null=null;
let submission=0;
let queuedCancellation:number|null=null;
let cancellation:{id:string;task:Promise<void>}|null=null;
let lastEdit: {id:string;at:number}|null=null;
const checkpoint=(state:WorkflowState)=>({undoStack:[...state.undoStack,{nodes:state.nodes,edges:state.edges}].slice(-50),redoStack:[]});
function findFreePosition(position:{x:number;y:number},nodes:AppNode[]) {
  const x=Math.round(position.x/20)*20,y=Math.round(position.y/20)*20;
  for(let i=0;i<100;i++) {
    const candidate={x:x+(i%5)*320,y:y+Math.floor(i/5)*280};
    if(!nodes.some(n=>Math.abs(n.position.x-candidate.x)<300&&Math.abs(n.position.y-candidate.y)<260))return candidate;
  }
  return {x:x+1600,y};
}
export const useWorkflowStore=create<WorkflowState>((set,get)=>({
  nodes:[],edges:[],workflowId:'',workflowHistory:[],selectedNodes:[],undoStack:[],redoStack:[],
  previewRunId:null,previewGraph:null,lastRunCompletedAt:null,isRunning:false,activeRunId:null,runError:null,runNotice:null,
  onNodesChange:(changes)=>{
    if(get().previewRunId||get().isRunning)return;
    const state=get();
    const edit=changes.some(c=>c.type==='remove'||(c.type==='position'&&c.dragging===true));
    const key='drag';const grouped=lastEdit?.id===key&&Date.now()-lastEdit.at<500;
    if(edit){if(!grouped)set(checkpoint(state));lastEdit={id:key,at:Date.now()};}
    const nodes=applyNodeChanges(changes,state.nodes);
    const ids=new Set(nodes.map(n=>n.id));
    set({nodes,edges:state.edges.filter(e=>ids.has(e.source)&&ids.has(e.target)),selectedNodes:nodes.filter(n=>n.selected).map(n=>n.id)});
  },
  onEdgesChange:(changes)=>{
    if(get().previewRunId||get().isRunning)return;
    if(changes.some(c=>c.type==='remove'))get().saveSnapshot();
    set({edges:applyEdgeChanges(changes,get().edges)});
  },
  onConnect:(connection)=>{
    if(get().previewRunId||get().isRunning)return;
    // React Flow's default concatenated ID can exceed saved-graph identifier limits.
    const edges=rfAddEdge({...connection,id:'id' in connection&&typeof connection.id==='string'?connection.id:uuidv4()},get().edges);
    const parsed=graphSchema.safeParse({nodes:get().nodes,edges});
    if(!parsed.success)throw new Error(parsed.error.issues[0].message);
    get().saveSnapshot();set({edges});
  },
  addNode:(type,position,id,data)=>{
    if(get().previewRunId||get().isRunning)return;
    if(!nodeTypes.includes(type as typeof nodeTypes[number]))return;
    get().saveSnapshot();
    set({nodes:[...get().nodes,{id:id||`${type}-${uuidv4()}`,type,position:findFreePosition(position,get().nodes),data:data||{}}]});
  },
  updateNodeData:(id,data)=>{
    if(get().previewRunId||get().isRunning)return;
    if(lastEdit?.id!==id||Date.now()-lastEdit.at>500)get().saveSnapshot();
    lastEdit={id,at:Date.now()};
    set({nodes:get().nodes.map(n=>n.id===id?{...n,data:{...n.data,...data,output:undefined,error:undefined,executionState:'idle'}}:n)});
  },
  removeNode:(id)=>{
    if(get().previewRunId||get().isRunning||!get().nodes.some(n=>n.id===id))return;
    get().saveSnapshot();set({nodes:get().nodes.filter(n=>n.id!==id),edges:get().edges.filter(e=>e.source!==id&&e.target!==id),selectedNodes:get().selectedNodes.filter(n=>n!==id)});
  },
  addEdge:(edge:Edge)=>{get().onConnect({...edge,sourceHandle:edge.sourceHandle ?? null,targetHandle:edge.targetHandle ?? null});},
  removeEdge:(id)=>{if(get().previewRunId||get().isRunning)return;get().saveSnapshot();set({edges:get().edges.filter(e=>e.id!==id)});},
  setSelectedNodes:(selectedNodes)=>set({selectedNodes}),
  saveSnapshot:()=>{lastEdit=null;set(checkpoint(get()));},
  undo:()=>{
    const s=get();if(s.previewRunId||s.isRunning||!s.undoStack.length)return;
    lastEdit=null;const previous=s.undoStack.at(-1)!;
    set({...previous,undoStack:s.undoStack.slice(0,-1),redoStack:[...s.redoStack,{nodes:s.nodes,edges:s.edges}]});
  },
  redo:()=>{
    const s=get();if(s.previewRunId||s.isRunning||!s.redoStack.length)return;
    lastEdit=null;set({...s.redoStack.at(-1)!,redoStack:s.redoStack.slice(0,-1),undoStack:[...s.undoStack,{nodes:s.nodes,edges:s.edges}]});
  },
  setNodeExecutionState:(id,state,error,output)=>set({nodes:get().nodes.map(n=>n.id===id?{...n,data:{...n.data,executionState:state,error,output}}:n)}),
  addHistoryEntry:run=>set({workflowHistory:[run,...get().workflowHistory]}),
  setNodesAndEdges:(nodes,edges)=>{lastEdit=null;set({nodes,edges,undoStack:[],redoStack:[],previewRunId:null,previewGraph:null,selectedNodes:[]});},
  importGraph:(input)=>{
    if(get().isRunning||get().previewRunId)throw new Error('Finish the run or close preview before importing');
    const graph=graphSchema.parse(input);get().saveSnapshot();set({nodes:graph.nodes,edges:graph.edges,selectedNodes:[]});
  },
  setWorkflowId:(workflowId)=>{
    if(get().workflowId===workflowId)return;
    submission++;queuedCancellation=null;cancellation=null;observation?.abort();observation=null;lastEdit=null;
    set({workflowId,nodes:[],edges:[],workflowHistory:[],selectedNodes:[],undoStack:[],redoStack:[],previewRunId:null,previewGraph:null,lastRunCompletedAt:null,isRunning:false,activeRunId:null,runError:null,runNotice:null});
  },
  setPreviewRun:run=>{
    if(get().isRunning)return;
    if(!run){set({previewRunId:null,previewGraph:null});return;}
    if(run.workflowId!==get().workflowId)return;
    const nodes=(run.snapshotNodes||[]).map(n=>{
      const exec=run.executions.find(e=>e.nodeId===n.id);
      return {...n,data:{...n.data,output:exec?.outputData?.output,error:exec?.error,executionState:exec?.status==='completed'?'success':exec?.status==='failed'||exec?.status==='blocked'?'error':'idle'}};
    });
    set({previewRunId:run.id,previewGraph:{nodes,edges:run.snapshotEdges||[]}});
  },
  applyPreview:()=>{
    const preview=get().previewGraph;if(!preview||get().isRunning)return;
    const graph=graphSchema.parse(preview);get().saveSnapshot();set({nodes:graph.nodes,edges:graph.edges,previewRunId:null,previewGraph:null});
  },
  resumeRun:async(runId)=>{
    if(get().isRunning)return;
    const workflowId=get().workflowId,controller=new AbortController();observation?.abort();observation=controller;
    set({isRunning:true,activeRunId:runId,runError:null,runNotice:null,previewRunId:null,previewGraph:null});
    const current=()=>get().workflowId===workflowId&&observation===controller&&!controller.signal.aborted;
    try {
      const response=await fetch(`/api/runs/${runId}`,{signal:controller.signal,cache:'no-store'});
      if(!response.ok)throw new Error(await responseError(response));
      const detail=await response.json();
      if(!current())return;
      if(detail.workflowId!==workflowId)throw new Error('This run belongs to another workflow');
      const original=graphSchema.parse({nodes:detail.snapshotNodes,edges:detail.snapshotEdges});
      const draft=graphSchema.parse({nodes:get().nodes,edges:get().edges});
      const applyResults=executionGraphKey(original)===executionGraphKey(draft);
      let failure: string | undefined = detail.error || detail.executions?.find((e:{status:string;error?:string})=>e.status==='failed')?.error;
      if(!applyResults)set({runNotice:'This run uses different node settings or connections. Open its history entry to view the results.'});
      else if(detail.executions?.length) {
        // Restore already recorded results before replay, including legacy runs without events.
        const executions=new Map<string,{status:string;error?:string;outputData?:{output?:unknown}}>(detail.executions.map((e:{nodeId:string})=>[e.nodeId,e]));
        set({nodes:get().nodes.map(n=>{
          const exec=executions.get(n.id);if(!exec)return n;
          const state=exec.status==='completed'?'success':['failed','blocked','cancelled'].includes(exec.status)?'error':exec.status==='running'?'running':'pending';
          return {...n,data:{...n.data,executionState:state,error:exec.error||undefined,output:exec.outputData?.output}};
        })});
      }
      await observeRun(runId,event=>{
        if(!current()||event.data.runId!==runId)return;
        const data=event.data;
        if(event.event==='node_start'&&applyResults)get().setNodeExecutionState(String(data.nodeId),'running');
        else if(event.event==='node_done') {
          if(data.status==='error'&&typeof data.error==='string')failure ||= data.error;
          if(applyResults)get().setNodeExecutionState(String(data.nodeId),data.status==='error'?'error':'success',typeof data.error==='string'?data.error:undefined,data.output);
        }
        else if(event.event==='complete') {
          const cancelled=data.status==='cancelled',failed=data.status!=='completed';
          set({lastRunCompletedAt:Date.now(),...(cancelled?{runNotice:'Run cancelled.'}:get().runNotice==='Cancelling run…'?{runNotice:data.status==='completed'?'Run completed before cancellation took effect.':null}:{}),runError:failed&&!cancelled?String(data.error||failure||`Run ${data.status}`):null,...(applyResults?{nodes:get().nodes.map(n=>['running','pending'].includes(String(n.data.executionState))?{...n,data:{...n.data,executionState:failed?'error':'idle',error:cancelled?'Run cancelled before this node completed':failed?'Run ended before this node completed':undefined}}:n)}:{})});
        }
      },controller.signal);
    }catch(error){if(current())set({runError:errorMessage(error,'Progress connection failed')});}
    finally{if(current()){set({isRunning:false,activeRunId:null});observation=null;}}
  },
  cancelRun:async()=>{
    const id=get().activeRunId,workflowId=get().workflowId;
    if(!get().isRunning)return;
    queuedCancellation=submission;set({runNotice:'Cancelling run…'});
    if(!id)return;
    if(cancellation?.id===id)return cancellation.task;
    const task=cancelRunRequest(id).catch(error=>{
      if(get().workflowId===workflowId&&get().activeRunId===id)set({runNotice:null,runError:error instanceof Error?error.message:'Could not cancel run'});
    });
    cancellation={id,task};await task;
  },
  runWorkflow:async(scope,nodeId)=>{
    if(get().isRunning||get().previewRunId)return;
    const s=get();let snapshot:Snapshot;
    try{snapshot=graphSchema.parse({nodes:s.nodes,edges:s.edges});}catch(error){set({runError:errorMessage(error,'Invalid graph')});return;}
    const nodeIds=scope==='single'&&nodeId?[nodeId]:scope==='selected'?s.selectedNodes:s.nodes.map(n=>n.id);
    if(!nodeIds.length){set({runError:'Add or select nodes before running'});return;}
    const planned=executionScope(snapshot as Parameters<typeof executionScope>[0],nodeIds);
    const clientRunId=uuidv4();cancellation=null;
    set({isRunning:true,activeRunId:clientRunId,runError:null,runNotice:null,nodes:s.nodes.map(n=>planned.has(n.id)?{...n,data:{...n.data,executionState:'pending',error:undefined,output:undefined}}:n)});
    const workflowId=s.workflowId,token=++submission;queuedCancellation=null;
    try{
      const runId=await submitRun({...snapshot,workflowId,scope,nodeIds,idempotencyKey:clientRunId});
      if(get().workflowId!==workflowId||submission!==token)return;
      if(queuedCancellation===token){set({activeRunId:runId});await get().cancelRun();}
      if(get().workflowId!==workflowId||submission!==token)return;
      set({isRunning:false});await get().resumeRun(runId);
    }catch(error){if(get().workflowId===workflowId&&submission===token)set({isRunning:false,activeRunId:null,runNotice:null,runError:error instanceof Error?error.message:'Run failed',nodes:get().nodes.map(n=>n.data.executionState==='pending'?{...n,data:{...n.data,executionState:'error',error:'Run could not be submitted'}}:n)});}
  },
}));
