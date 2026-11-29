import { auth } from '@clerk/nextjs/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { provisionUser, rateLimit, serializable } from '@/lib/db';
import { apiError, HttpError, readJson } from '@/lib/http';
import { graphSchema } from '@/lib/workflow/graph';
import { assertOwnedMedia } from '@/lib/media';
const createSchema = z.object({name:z.string().trim().min(1).max(120),nodes:z.array(z.unknown()).default([]),edges:z.array(z.unknown()).default([])});
export async function GET(req:Request) {
  const {userId}=await auth();if(!userId)return new Response('Unauthorized',{status:401});
  try {
    const cursor=new URL(req.url).searchParams.get('cursor');if(cursor)z.string().uuid().parse(cursor);
    const items=await prisma.workflow.findMany({where:{user:{clerkId:userId}},select:{id:true,name:true,revision:true,updatedAt:true,thumbnail:true},orderBy:[{updatedAt:'desc'},{id:'desc'}],take:51,...(cursor?{cursor:{id:cursor},skip:1}:{})});
    const more=items.length>50; if(more)items.pop();
    return Response.json({items,nextCursor:more?items.at(-1)!.id:null},{headers:{'Cache-Control':'private, no-store'}});
  }catch(error){return apiError(error);}
}
export async function POST(req:Request) {
  const {userId}=await auth();if(!userId)return new Response('Unauthorized',{status:401});
  try {
    const body=createSchema.parse(await readJson(req)),graph=graphSchema.parse(body);
    await rateLimit(userId,'create-workflow',30,3600);
    const user=await provisionUser(userId);await assertOwnedMedia(user.id,graph);
    const workflow=await serializable(async tx=>{
      if(await tx.workflow.count({where:{userId:user.id}})>=1000)throw new HttpError(429,'Workflow limit reached');
      return tx.workflow.create({data:{name:body.name,userId:user.id,nodes:graph.nodes,edges:graph.edges},select:{id:true,revision:true}});
    });
    return Response.json(workflow,{status:201});
  }catch(error){return apiError(error);}
}
