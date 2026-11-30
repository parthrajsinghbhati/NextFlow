import { auth } from '@clerk/nextjs/server';
import { prisma } from '@/lib/prisma';
import { apiError, HttpError } from '@/lib/http';
import { fetchPrivateAsset } from '@/lib/media';

export const dynamic='force-dynamic';
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}) {
  const {userId}=await auth();if(!userId)return new Response('Unauthorized',{status:401});
  try {
    const {id}=await params;
    const asset=await prisma.asset.findFirst({where:{id,status:'ready',user:{clerkId:userId,deletedAt:null}}});
    if(!asset)throw new HttpError(404,'Asset not found');
    if(asset.deliveryType!=='authenticated'||!asset.format)throw new HttpError(503,'Media privacy migration is still in progress');
    const range=req.headers.get('range');
    if(range&&!/^bytes=\d*-\d*$/.test(range))return new Response(null,{status:416});
    const upstream=await fetchPrivateAsset(asset,req.signal,range||undefined);
    if(upstream.status===416)return new Response(null,{status:416});
    if(!upstream.ok||!upstream.body)throw new HttpError(502,'Media is temporarily unavailable');
    if(!upstream.headers.get('content-type')?.startsWith(`${asset.kind}/`)){await upstream.body.cancel();throw new HttpError(502,'Unexpected media response');}
    const maximum=(asset.kind==='image'?10:50)*1024*1024;
    const limit=Math.min(asset.bytes || maximum,maximum);
    const length=Number(upstream.headers.get('content-length'));
    if(length>limit){await upstream.body.cancel();throw new HttpError(502,'Unexpected media size');}
    let transferred=0;
    const bounded=new TransformStream<Uint8Array,Uint8Array>({transform(chunk,controller){transferred+=chunk.byteLength;if(transferred>limit)throw new Error('Media size exceeded');controller.enqueue(chunk);}});
    const headers=new Headers({'Content-Type':upstream.headers.get('content-type')!,'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Disposition':`inline; filename="${asset.id}.${asset.format}"`});
    for(const name of ['content-length','content-range','accept-ranges']){const value=upstream.headers.get(name);if(value)headers.set(name,value);}
    return new Response(upstream.body.pipeThrough(bounded),{status:upstream.status,headers});
  }catch(error){return apiError(error);}
}
