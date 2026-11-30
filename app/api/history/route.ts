import {auth} from '@clerk/nextjs/server';
import {z} from 'zod';
import {prisma} from '@/lib/prisma';
import {apiError} from '@/lib/http';
export async function GET(req:Request) {
 const {userId}=await auth();if(!userId)return new Response('Unauthorized',{status:401});
 try {
  const params=new URL(req.url).searchParams;
  const workflowId=z.string().uuid().parse(params.get('workflowId'));
  const cursor=params.get('cursor');if(cursor)z.string().uuid().parse(cursor);
  const items=await prisma.workflowRun.findMany({where:{workflowId,workflow:{user:{clerkId:userId,deletedAt:null}}},select:{id:true,workflowId:true,status:true,error:true,createdAt:true,updatedAt:true,startedAt:true,completedAt:true,executions:{select:{id:true,nodeId:true,nodeType:true,status:true,startedAt:true,completedAt:true},orderBy:[{startedAt:'asc'},{id:'asc'}]}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:21,...(cursor?{cursor:{id:cursor},skip:1}:{})});
  const more=items.length>20;if(more)items.pop();
  return Response.json({items,nextCursor:more?items.at(-1)!.id:null},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return apiError(error);}
}
