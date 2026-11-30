import { randomUUID } from 'node:crypto';
import type { Asset } from '@prisma/client';
import { prisma } from './prisma';
import { cloudAction, cloudResource } from './media';

export async function claimAssetDeletion() {
  const now=new Date(),owner=randomUUID(),lease=new Date(Date.now()+120_000);
  const rows=await prisma.$queryRaw<Asset[]>`
    UPDATE "Asset" SET "status"='deleting', "cleanupOwner"=${owner}, "cleanupLeaseAt"=${lease}, "cleanupAttempts"="cleanupAttempts"+1
    WHERE "id"=(SELECT a."id" FROM "Asset" a JOIN "User" u ON u."id"=a."userId"
      WHERE a."uploadExpiresAt"<=${now} AND a."cleanupAfter"<=${now} AND (
        a."status"='pending' OR
        (a."status"='ready' AND (a."cleanupOwner" IS NULL OR a."cleanupLeaseAt"<${now}) AND (a."retainUntil"<=${now} OR u."deletedAt" IS NOT NULL)
          AND NOT EXISTS (SELECT 1 FROM "AssetReference" r WHERE r."assetId"=a."id")) OR
        (a."status"='deleting' AND a."cleanupLeaseAt"<${now}))
      ORDER BY a."cleanupAfter",a."id" FOR UPDATE OF a SKIP LOCKED LIMIT 1) RETURNING *`;
  return rows[0]||null;
}
export async function cleanupOneAsset(signal?:AbortSignal) {
  const asset=await claimAssetDeletion();if(!asset)return false;
  try {
    // resource_type is not part of Cloudinary upload signatures. Remove every possible namespace.
    for(const kind of ['image','video','raw'])for(const type of ['authenticated','upload']){
      signal?.throwIfAborted();
      const result=await cloudAction(kind,'destroy',{public_id:asset.publicId,type,invalidate:'true'},signal);
      if(!['ok','not found'].includes(result.result))throw new Error('Cloud deletion was not acknowledged');
    }
    await prisma.asset.deleteMany({where:{id:asset.id,status:'deleting',cleanupOwner:asset.cleanupOwner}});
    return true;
  }catch {
    await prisma.asset.updateMany({where:{id:asset.id,cleanupOwner:asset.cleanupOwner},data:{cleanupLeaseAt:new Date(0),cleanupAfter:new Date(Date.now()+Math.min(3_600_000,30_000*2**Math.min(asset.cleanupAttempts,10))),cleanupError:'Cloud deletion failed; scheduled for retry'}});
    return false;
  }
}
export async function privatizeOneLegacyAsset(signal?:AbortSignal) {
  const now=new Date(),owner=randomUUID();
  const rows=await prisma.$queryRaw<Asset[]>`
    UPDATE "Asset" SET "cleanupOwner"=${owner}, "cleanupLeaseAt"=${new Date(Date.now()+120_000)}
    WHERE "id"=(SELECT a."id" FROM "Asset" a JOIN "User" u ON u."id"=a."userId"
      WHERE a."status"='ready' AND a."deliveryType"='upload' AND u."deletedAt" IS NULL
      AND a."cleanupAfter"<=${now} AND (a."cleanupOwner" IS NULL OR a."cleanupLeaseAt"<${now})
      ORDER BY a."createdAt" FOR UPDATE OF a SKIP LOCKED LIMIT 1) RETURNING *`;
  const asset=rows[0];if(!asset)return false;
  try {
    signal?.throwIfAborted();
    // Check the destination first: a previous rename may have succeeded before a DB/network failure.
    let data=await cloudResource(asset.publicId,asset.kind,'authenticated');
    if(!data)data=await cloudAction(asset.kind,'rename',{from_public_id:asset.publicId,to_public_id:asset.publicId,type:'upload',to_type:'authenticated',overwrite:'false',invalidate:'true'},signal);
    if(data.public_id!==asset.publicId||data.type!=='authenticated'||typeof data.format!=='string'||!Number.isSafeInteger(data.bytes))throw new Error('Unexpected cloud metadata');
    await prisma.asset.updateMany({where:{id:asset.id,status:'ready',cleanupOwner:owner},data:{deliveryType:'authenticated',format:data.format,bytes:data.bytes,cleanupOwner:null,cleanupLeaseAt:null,cleanupError:null}});
    return true;
  }catch {
    await prisma.asset.updateMany({where:{id:asset.id,cleanupOwner:owner},data:{cleanupOwner:null,cleanupLeaseAt:null,cleanupAfter:new Date(Date.now()+60_000),cleanupError:'Privacy conversion failed; scheduled for retry'}});
    return false;
  }
}
