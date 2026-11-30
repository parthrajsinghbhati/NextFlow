import { auth } from '@clerk/nextjs/server';
import { prisma } from '@/lib/prisma';
import { apiError, HttpError } from '@/lib/http';
type Context = {params:Promise<{id:string}>};
export async function GET(_req: Request,{params}:Context) {
  const {userId}=await auth(); if(!userId) return new Response('Unauthorized',{status:401});
  try {
    const {id}=await params;
    const run=await prisma.workflowRun.findFirst({where:{id,workflow:{user:{clerkId:userId}}},select:{id:true,workflowId:true,status:true,error:true,createdAt:true,startedAt:true,completedAt:true,snapshotNodes:true,snapshotEdges:true,executions:{orderBy:[{startedAt:'asc'},{id:'asc'}]}}});
    if(!run) throw new HttpError(404,'Run not found');
    return Response.json(run,{headers:{'Cache-Control':'private, no-store'}});
  } catch(error){return apiError(error);}
}
export async function PATCH(_req:Request,{params}:Context) {
  const {userId}=await auth(); if(!userId) return new Response('Unauthorized',{status:401});
  try {
    const {id}=await params;
    await prisma.$transaction(async tx=>{
      const run=await tx.workflowRun.findFirst({where:{id,workflow:{user:{clerkId:userId}}},select:{status:true}});
      if(!run) throw new HttpError(404,'Run not found');
      const cancelled=await tx.workflowRun.updateMany({where:{id,status:'pending'},data:{status:'cancelled',cancelRequested:true,completedAt:new Date()}});
      if(cancelled.count) await tx.runEvent.create({data:{runId:id,event:'complete',payload:{runId:id,status:'cancelled'}}});
      else if(run.status==='running') await tx.workflowRun.updateMany({where:{id,status:'running'},data:{cancelRequested:true}});
      // Repeated cancellation of a terminal run is a harmless no-op.
    });
    return new Response(null,{status:204});
  } catch(error){return apiError(error);}
}

export async function DELETE(_req:Request,{params}:Context) {
  const {userId}=await auth();if(!userId)return new Response('Unauthorized',{status:401});
  try {
    const {id}=await params;
    const deleted=await prisma.workflowRun.deleteMany({where:{id,workflow:{user:{clerkId:userId}},status:{in:['completed','failed','cancelled']}}});
    if(!deleted.count){
      const existing=await prisma.workflowRun.findFirst({where:{id,workflow:{user:{clerkId:userId}}},select:{id:true}});
      throw new HttpError(existing?409:404,existing?'Cancel the active run before deleting it':'Run not found');
    }
    return new Response(null,{status:204});
  }catch(error){return apiError(error);}
}
