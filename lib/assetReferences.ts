import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { HttpError } from './http';
import type { Graph } from './workflow/graph';

export const ASSET_RETENTION_MS = 30 * 24 * 60 * 60_000;
export const UPLOAD_VALIDITY_MS = 2 * 60 * 60_000;
export const privateAssetUrl = (id: string) => `/api/assets/${id}`;
export function graphMedia(graph: Graph): string[] {
  return [...new Set(graph.nodes.flatMap(n => [n.data.image_url,n.data.video_url]).filter((url):url is string=>Boolean(url)))];
}
export async function ownedGraphAssets(userId: string, graph: Graph, db: Pick<Prisma.TransactionClient,'asset'> = prisma) {
  const urls = graphMedia(graph);
  if (!urls.length) return [];
  const assets = await db.asset.findMany({where:{userId,status:'ready',user:{deletedAt:null},OR:[{url:{in:urls}},{legacyUrl:{in:urls}}]}});
  const kinds = new Map(assets.flatMap(a => [[a.url,a.kind],[a.legacyUrl,a.kind]]));
  if (graph.nodes.some(n=>(n.data.image_url&&kinds.get(n.data.image_url)!=='image')||(n.data.video_url&&kinds.get(n.data.video_url)!=='video'))) throw new HttpError(400,'Upload media to your account before using it');
  return assets;
}
/** Call after locking the user and inside the same transaction as the graph/run write. */
export async function syncAssetReferences(tx: Prisma.TransactionClient, userId: string, graph: Graph, parent: {workflowId:string}|{runId:string}, options: {newParent?:boolean} = {}) {
  const urls = graphMedia(graph),retainUntil = new Date(Date.now()+ASSET_RETENTION_MS);
  // Updating the asset row serializes graph admission against the collector's conditional claim.
  if(urls.length) await tx.asset.updateMany({where:{userId,status:'ready',OR:[{url:{in:urls}},{legacyUrl:{in:urls}}]},data:{retainUntil}});
  const assets = await ownedGraphAssets(userId,graph,tx);
  if(!options.newParent) {
    await tx.asset.updateMany({where:{references:{some:parent}},data:{retainUntil}});
    await tx.assetReference.deleteMany({where:parent});
  }
  if(assets.length) await tx.assetReference.createMany({data:assets.map(a=>({assetId:a.id,...parent})),skipDuplicates:true});
}
export async function retainRemovedReferences(tx: Prisma.TransactionClient, parent: {workflowId:string}|{runId:string}) {
  await tx.asset.updateMany({where:{references:{some:parent}},data:{retainUntil:new Date(Date.now()+ASSET_RETENTION_MS)}});
}

/** Never return a legacy public Cloudinary URL to a browser, even when stored in historical JSON. */
export async function privateMediaResponse<T>(value: T, clerkId: string): Promise<T> {
  const candidates = new Set<string>();
  const collect = (entry: unknown): void => {
    if(typeof entry==='string' && entry.startsWith('https://res.cloudinary.com/'))candidates.add(entry);
    else if(Array.isArray(entry))entry.forEach(collect);
    else if(entry&&typeof entry==='object'&&!(entry instanceof Date))Object.values(entry).forEach(collect);
  };
  collect(value); if(!candidates.size)return value;
  const assets = await prisma.asset.findMany({where:{user:{clerkId,deletedAt:null},status:'ready',legacyUrl:{in:[...candidates]}},select:{id:true,legacyUrl:true}});
  const aliases = new Map(assets.map(a=>[a.legacyUrl,privateAssetUrl(a.id)]));
  const replace = (entry:unknown):unknown => {
    if(typeof entry==='string'&&candidates.has(entry))return aliases.get(entry)||'';
    if(Array.isArray(entry))return entry.map(replace);
    if(entry&&typeof entry==='object'&&!(entry instanceof Date))return Object.fromEntries(Object.entries(entry).map(([key,item])=>[key,replace(item)]));
    return entry;
  };
  return replace(value) as T;
}
