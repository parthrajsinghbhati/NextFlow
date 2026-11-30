import { createHash, randomUUID } from 'node:crypto';
import type { Asset } from '@prisma/client';
import { HttpError } from './http';
import { prisma } from './prisma';
import { lockActiveUser } from './accounts';
import { ASSET_RETENTION_MS, UPLOAD_VALIDITY_MS, ownedGraphAssets, privateAssetUrl } from './assetReferences';
import type { Graph } from './workflow/graph';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export function cloudinaryConfig() {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY, secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud || !/^[a-zA-Z0-9_-]+$/.test(cloud) || !apiKey || !secret) throw new HttpError(503, 'Media storage is not configured');
  return { cloud, apiKey, secret };
}
export function signParameters(params: Record<string, string>, secret: string) {
  return createHash('sha256').update(Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&') + secret).digest('hex');
}
export async function uploadParameters(userId: string, kind: 'image' | 'video', runId?: string) {
  const config = cloudinaryConfig(),id = randomUUID();
  const publicId = `nextflow/${userId}/${id}`;
  await prisma.$transaction(async tx => {
    await lockActiveUser(tx,userId);
    if(runId && !await tx.workflowRun.findFirst({where:{id:runId,status:'running',cancelRequested:false,workflow:{userId}},select:{id:true}})) throw new Error('Run is no longer active');
    await tx.asset.create({data:{id,userId,publicId,url:privateAssetUrl(id),kind,status:'pending',deliveryType:'authenticated',uploadExpiresAt:new Date(Date.now()+UPLOAD_VALIDITY_MS),retainUntil:new Date(Date.now()+ASSET_RETENTION_MS)}});
    if(runId)await tx.assetReference.create({data:{assetId:id,runId}});
  });
  const params = {
    timestamp:String(Math.floor(Date.now()/1000)),public_id:publicId,type:'authenticated',overwrite:'false',
    allowed_formats:kind==='image'?'jpg,png,webp,gif':'mp4,mov,webm,m4v',
  };
  return {cloud:config.cloud,apiKey:config.apiKey,params,signature:signParameters(params,config.secret)};
}
export function validateMediaUrl(value: string, cloud: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('Invalid media URL'); }
  if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com' || url.port || url.username || url.password || url.search || url.hash ||
      !url.pathname.startsWith(`/${cloud}/`) || /%2e|%2f|%5c/i.test(value)) throw new Error('Media URL is not allowed');
  return url;
}
export async function readBounded(res: Response, maxBytes: number): Promise<Buffer> {
  if (!res.ok || !res.body) { await res.body?.cancel(); throw new Error('Media download failed'); }
  if (Number(res.headers.get('content-length')) > maxBytes) { await res.body.cancel(); throw new Error('Media is too large'); }
  const reader = res.body.getReader(); const chunks: Uint8Array[] = []; let total = 0;
  try {
    while (true) {
      const {done,value} = await reader.read(); if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); throw new Error('Media is too large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks);
}
export async function ownedAsset(userId: string, reference: string, kind?: string) {
  if(!userId)throw new HttpError(404,'Asset not found');
  const asset = await prisma.asset.findFirst({where:{userId,status:'ready',user:{deletedAt:null},...(kind?{kind}:{}),OR:[{url:reference},{legacyUrl:reference}]}});
  if(!asset)throw new HttpError(404,'Asset not found');
  if(asset.deliveryType!=='authenticated'||!asset.format)throw new HttpError(503,'Media privacy migration is still in progress');
  return asset;
}
/** Signed provider URLs stay on the server. Browser URLs always require an owner session. */
export function privateDownloadUrl(asset: Pick<Asset,'publicId'|'format'|'kind'|'deliveryType'>) {
  const {cloud,apiKey,secret} = cloudinaryConfig();
  if(!['image','video'].includes(asset.kind)||asset.deliveryType!=='authenticated'||!formats(asset.kind).includes(asset.format))throw new Error('Invalid private asset metadata');
  const params={public_id:asset.publicId,format:asset.format,type:'authenticated',timestamp:String(Math.floor(Date.now()/1000)),expires_at:String(Math.floor(Date.now()/1000)+60)};
  return `https://api.cloudinary.com/v1_1/${cloud}/${asset.kind}/download?${new URLSearchParams({...params,api_key:apiKey,signature:signParameters(params,secret)})}`;
}
export async function fetchPrivateAsset(asset: Asset, signal?: AbortSignal, range?: string) {
  const {cloud}=cloudinaryConfig();let target=privateDownloadUrl(asset);
  const boundedSignal=signal?AbortSignal.any([signal,AbortSignal.timeout(30_000)]):AbortSignal.timeout(30_000);
  for(let redirects=0;redirects<3;redirects++) {
    const response=await fetch(target,{redirect:'manual',signal:boundedSignal,headers:range?{Range:range}:{}});
    if(response.status>=300&&response.status<400) {
      const location=response.headers.get('location');await response.body?.cancel();
      if(!location)throw new Error('Invalid media redirect');
      const next=new URL(location,target);
      if(next.protocol!=='https:'||next.hostname!=='res.cloudinary.com'||next.port||next.username||next.password||!next.pathname.startsWith(`/${cloud}/`))throw new Error('Unsafe media redirect');
      target=next.href;continue;
    }
    return response;
  }
  throw new Error('Too many media redirects');
}
export async function downloadMedia(reference: string, kind: 'image'|'video', signal: AbortSignal|undefined, userId: string) {
  const asset=await ownedAsset(userId,reference,kind);
  const response=await fetchPrivateAsset(asset,signal);
  if(!response.headers.get('content-type')?.startsWith(`${kind}/`)){await response.body?.cancel();throw new Error('Unexpected media type');}
  return readBounded(response,kind==='image'?MAX_IMAGE_BYTES:MAX_VIDEO_BYTES);
}
export async function assertOwnedMedia(userId: string, graph: Graph) { await ownedGraphAssets(userId,graph); }
const formats=(kind:string)=>kind==='image'?['jpg','png','webp','gif']:['mp4','mov','webm','m4v'];
export async function cloudResource(publicId: string, kind: string, deliveryType: string) {
  const {cloud,apiKey,secret}=cloudinaryConfig();
  const response=await fetch(`https://api.cloudinary.com/v1_1/${cloud}/resources/${kind}/${deliveryType}/${encodeURIComponent(publicId)}`,{headers:{Authorization:`Basic ${Buffer.from(`${apiKey}:${secret}`).toString('base64')}`},signal:AbortSignal.timeout(15_000),redirect:'error'});
  if(response.status===404)return null;
  if(!response.ok)throw new Error('Cloud resource verification failed');
  return response.json();
}
export async function cloudAction(kind: string, action: 'destroy'|'rename', values: Record<string,string>, signal?: AbortSignal) {
  const {cloud,apiKey,secret}=cloudinaryConfig();
  const params={...values,timestamp:String(Math.floor(Date.now()/1000))};
  const response=await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${kind}/${action}`,{method:'POST',body:new URLSearchParams({...params,api_key:apiKey,signature:signParameters(params,secret)}),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15_000)]):AbortSignal.timeout(15_000),redirect:'error'});
  if(!response.ok)throw new Error(`Cloud ${action} failed (${response.status})`);
  return response.json();
}
export async function registerUpload(userId: string, publicId: string, kind: 'image'|'video') {
  const ticket=await prisma.asset.findFirst({where:{publicId,userId,kind,status:{in:['pending','ready']},user:{deletedAt:null}}});
  if(!ticket)throw new HttpError(400,'Upload intent was not issued to this account');
  if(ticket.status==='ready')return ticket;
  if(ticket.uploadExpiresAt<new Date())throw new HttpError(400,'Upload intent expired');
  const data=await cloudResource(publicId,kind,'authenticated');
  if(!data||data.public_id!==publicId||data.resource_type!==kind||data.type!=='authenticated'||!Number.isSafeInteger(data.bytes)||data.bytes<=0||data.bytes>(kind==='image'?MAX_IMAGE_BYTES:MAX_VIDEO_BYTES)||!formats(kind).includes(data.format))throw new HttpError(400,'Uploaded media does not meet size, privacy, or format restrictions');
  return prisma.$transaction(async tx=>{
    await lockActiveUser(tx,userId);
    const changed=await tx.asset.updateMany({where:{id:ticket.id,status:'pending'},data:{status:'ready',format:data.format,bytes:data.bytes,retainUntil:new Date(Date.now()+ASSET_RETENTION_MS)}});
    const result=await tx.asset.findUniqueOrThrow({where:{id:ticket.id}});
    if(!changed.count&&result.status!=='ready')throw new HttpError(409,'Upload is no longer available');
    return result;
  });
}
export async function storeImage(userId: string, buffer: Buffer, runId: string, signal?: AbortSignal) {
  if(buffer.length>MAX_IMAGE_BYTES)throw new Error('Generated image is too large');
  const {cloud,apiKey,params,signature}=await uploadParameters(userId,'image',runId);
  const form=new FormData();for(const [key,value]of Object.entries(params))form.append(key,value);
  form.append('api_key',apiKey);form.append('signature',signature);form.append('file',new Blob([new Uint8Array(buffer)],{type:'image/jpeg'}),'output.jpg');
  const response=await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`,{method:'POST',body:form,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(30_000)]):AbortSignal.timeout(30_000),redirect:'error'});
  if(!response.ok)throw new Error('Could not store generated image');
  const data=await response.json();
  if(data.public_id!==params.public_id||data.type!=='authenticated'||data.resource_type!=='image'||data.format!=='jpg')throw new Error('Unexpected asset response');
  const asset=await prisma.$transaction(async tx=>{
    await lockActiveUser(tx,userId);
    const changed=await tx.asset.updateMany({where:{publicId:params.public_id,status:'pending'},data:{status:'ready',format:'jpg',bytes:buffer.length}});
    if(!changed.count)throw new Error('Asset was cancelled');
    return tx.asset.findUniqueOrThrow({where:{publicId:params.public_id}});
  });
  return asset.url;
}
