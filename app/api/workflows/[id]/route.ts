import {auth} from '@clerk/nextjs/server';
import {z} from 'zod';
import {prisma} from '@/lib/prisma';
import {apiError,HttpError,readJson} from '@/lib/http';
import {rateLimit} from '@/lib/db';
import {graphSchema} from '@/lib/workflow/graph';
import {assertOwnedMedia} from '@/lib/media';
import {lockActiveUser} from '@/lib/accounts';
import {syncAssetReferences,retainRemovedReferences,privateMediaResponse} from '@/lib/assetReferences';
type Context={params:Promise<{id:string}>};
const updateSchema=z.object({revision:z.number().int().nonnegative(),name:z.string().trim().min(1).max(120).optional(),nodes:z.array(z.unknown()).optional(),edges:z.array(z.unknown()).optional()}).strict().refine(b=>(b.nodes===undefined)===(b.edges===undefined),'Save nodes and edges together');
export async function GET(_req:Request,{params}:Context) {
 const {userId}=await auth();if(!userId)return new Response('Unauthorized',{status:401});
 try {
  const {id}=await params;
  const workflow=await prisma.workflow.findFirst({where:{id,user:{clerkId:userId,deletedAt:null}}});
  if(!workflow)throw new HttpError(404,'Workflow not found');
  return Response.json(await privateMediaResponse(workflow,userId),{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return apiError(error);}
}
export async function PUT(req:Request,{params}:Context) {
 const {userId}=await auth();if(!userId)return new Response('Unauthorized',{status:401});
 try {
  const {id}=await params,body=updateSchema.parse(await readJson(req));
  await rateLimit(userId,'save',120);
  const existing=await prisma.workflow.findFirst({where:{id,user:{clerkId:userId,deletedAt:null}},select:{userId:true}});
  if(!existing)throw new HttpError(404,'Workflow not found');
  const graph=body.nodes?graphSchema.parse({nodes:body.nodes,edges:body.edges}):undefined;
  if(graph)await assertOwnedMedia(existing.userId,graph);
  const workflow=await prisma.$transaction(async tx=>{
    await lockActiveUser(tx,existing.userId);
    const updated=await tx.workflow.updateMany({where:{id,userId:existing.userId,revision:body.revision},data:{name:body.name,...(graph?{nodes:graph.nodes,edges:graph.edges}:{}),revision:{increment:1}}});
    if(!updated.count)throw new HttpError(409,'This workflow changed in another tab. Export your draft, then reload before saving.');
    if(graph)await syncAssetReferences(tx,existing.userId,graph,{workflowId:id});
    return tx.workflow.findUniqueOrThrow({where:{id},select:{id:true,revision:true,updatedAt:true}});
  });
  return Response.json(workflow);
 }catch(error){return apiError(error);}
}
export const POST=PUT;
export async function DELETE(_req:Request,{params}:Context) {
 const {userId}=await auth();if(!userId)return new Response('Unauthorized',{status:401});
 try {
  const {id}=await params;
  const deleted=await prisma.$transaction(async tx=>{
    const owned=await tx.workflow.findFirst({where:{id,user:{clerkId:userId,deletedAt:null}},select:{id:true}});
    if(!owned)throw new HttpError(404,'Workflow not found');
    await retainRemovedReferences(tx,{workflowId:id});
    return tx.workflow.deleteMany({where:{id,user:{clerkId:userId,deletedAt:null},runs:{none:{status:{in:['pending','running']}}}}});
  });
  if(!deleted.count){
    const existing=await prisma.workflow.findFirst({where:{id,user:{clerkId:userId,deletedAt:null}},select:{id:true}});
    throw new HttpError(existing?409:404,existing?'Cancel active runs before deleting this workflow':'Workflow not found');
  }
  return new Response(null,{status:204});
 }catch(error){return apiError(error);}
}
