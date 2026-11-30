import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { HttpError } from './http';

export async function lockActiveUser(tx: Prisma.TransactionClient, id: string) {
  const active = await tx.user.updateMany({where:{id,deletedAt:null},data:{updatedAt:new Date()}});
  if (!active.count) throw new HttpError(403, 'Account is no longer active');
}

/** A permanent minimal tombstone prevents late webhooks/provisioning from resurrecting an erased account. */
export async function eraseAccount(clerkId: string, deletedAt = new Date()) {
  await prisma.$transaction(async tx => {
    const user = await tx.user.upsert({where:{clerkId},update:{deletedAt,email:null},create:{clerkId,deletedAt}});
    await tx.workflowRun.updateMany({where:{workflow:{userId:user.id},status:{in:['pending','running']}},data:{cancelRequested:true}});
    // This cascades through job events, executions, and asset references, fencing active workers.
    await tx.workflow.deleteMany({where:{userId:user.id}});
    // Asset rows are durable deletion records until the cloud confirms deletion.
    await tx.asset.updateMany({where:{userId:user.id,status:{not:'deleted'}},data:{cleanupAfter:new Date()}});
  });
}
