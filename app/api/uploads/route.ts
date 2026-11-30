import {auth} from '@clerk/nextjs/server';
import {z} from 'zod';
import {apiError,readJson} from '@/lib/http';
import {provisionUser,rateLimit} from '@/lib/db';
import {registerUpload,uploadParameters} from '@/lib/media';
const uploadSchema=z.object({kind:z.enum(['image','video']),publicId:z.string().max(200).optional()});
export async function POST(req:Request) {
 const {userId}=await auth();if(!userId)return new Response('Unauthorized',{status:401});
 try {
  const body=uploadSchema.parse(await readJson(req,4096));
  await rateLimit(userId,'uploads',30,3600);
  const user=await provisionUser(userId);
  if(body.publicId){const asset=await registerUpload(user.id,body.publicId,body.kind);return Response.json({url:asset.url});}
  return Response.json(await uploadParameters(user.id,body.kind));
 }catch(error){return apiError(error);}
}
