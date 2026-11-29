import { createHash, randomUUID } from 'node:crypto';
import { HttpError } from './http';
import { prisma } from './prisma';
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
export function uploadParameters(userId: string, kind: 'image' | 'video') {
  const config = cloudinaryConfig();
  const params = {
    timestamp: String(Math.floor(Date.now() / 1000)), public_id: `nextflow/${userId}/${randomUUID()}`,
    overwrite: 'false', allowed_formats: kind === 'image' ? 'jpg,png,webp,gif' : 'mp4,mov,webm,m4v',
  };
  return { cloud: config.cloud, apiKey: config.apiKey, params, signature: signParameters(params, config.secret) };
}
export function validateMediaUrl(value: string, cloud: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('Invalid media URL'); }
  if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com' || url.port || url.username || url.password || url.search || url.hash ||
      !url.pathname.startsWith(`/${cloud}/`) || /%2e|%2f|%5c/i.test(value)) throw new Error('Media URL is not allowed');
  return url;
}
export async function readBounded(res: Response, maxBytes: number): Promise<Buffer> {
  if (!res.ok || !res.body) throw new Error('Media download failed');
  if (Number(res.headers.get('content-length')) > maxBytes) { await res.body.cancel(); throw new Error('Media is too large'); }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = []; let total = 0;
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
export async function downloadMedia(url: string, kind: 'image' | 'video', signal?: AbortSignal) {
  const { cloud } = cloudinaryConfig();
  validateMediaUrl(url, cloud);
  const response = await fetch(url, { redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000) });
  const mime = response.headers.get('content-type') || '';
  if (!mime.startsWith(`${kind}/`)) { await response.body?.cancel(); throw new Error('Unexpected media type'); }
  return readBounded(response, kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES);
}
export async function assertOwnedMedia(userId: string, graph: Graph) {
  const urls = [...new Set(graph.nodes.flatMap(n => [n.data.image_url, n.data.video_url]).filter((v): v is string => Boolean(v)))];
  if (!urls.length) return;
  const assets = await prisma.asset.findMany({ where: {userId, url: {in: urls}}, select: {url:true,kind:true} });
  const kinds = new Map(assets.map(a => [a.url,a.kind]));
  if (graph.nodes.some(n => (n.data.image_url && kinds.get(n.data.image_url) !== 'image') || (n.data.video_url && kinds.get(n.data.video_url) !== 'video'))) throw new HttpError(400, 'Upload media to your account before using it');
}
export async function registerUpload(userId: string, publicId: string, kind: 'image' | 'video') {
  if (!new RegExp(`^nextflow/${userId}/[a-f0-9-]{36}$`).test(publicId)) throw new HttpError(400, 'Invalid upload ID');
  const { cloud, apiKey, secret } = cloudinaryConfig();
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/resources/${kind}/upload/${encodeURIComponent(publicId)}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${secret}`).toString('base64')}` }, signal: AbortSignal.timeout(15_000), redirect: 'error',
  });
  if (!response.ok) throw new HttpError(400, 'Upload could not be verified');
  const data = await response.json();
  const formats = kind === 'image' ? ['jpg','png','webp','gif'] : ['mp4','mov','webm','m4v'];
  if (data.public_id !== publicId || data.resource_type !== kind || data.type !== 'upload' || !Number.isSafeInteger(data.bytes) || data.bytes <= 0 || data.bytes > (kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES) || !formats.includes(data.format)) throw new HttpError(400, 'Uploaded media does not meet size or format restrictions');
  validateMediaUrl(data.secure_url, cloud);
  return prisma.asset.upsert({where:{publicId},update:{},create:{userId,publicId,url:data.secure_url,kind,bytes:data.bytes}});
}
export async function storeImage(userId: string, buffer: Buffer) {
  if (buffer.length > MAX_IMAGE_BYTES) throw new Error('Generated image is too large');
  const { cloud, apiKey, params, signature } = uploadParameters(userId, 'image');
  const form = new FormData();
  for (const [key,value] of Object.entries(params)) form.append(key,value);
  form.append('api_key',apiKey); form.append('signature',signature);
  form.append('file',new Blob([new Uint8Array(buffer)],{type:'image/jpeg'}),'output.jpg');
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`,{method:'POST',body:form,signal:AbortSignal.timeout(30_000)});
  if (!response.ok) throw new Error('Could not store generated image');
  const data = await response.json();
  if (data.public_id !== params.public_id) throw new Error('Unexpected asset response');
  // Server-to-server upload is trusted; no extra Admin API request is needed.
  validateMediaUrl(data.secure_url, cloud);
  const asset = await prisma.asset.create({data:{userId,publicId:data.public_id,url:data.secure_url,kind:'image',bytes:buffer.length}});
  return asset.url;
}
