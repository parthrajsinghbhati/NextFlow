import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { HttpError } from './http';

export async function provisionUser(clerkId: string) {
  const user = await prisma.user.upsert({ where: { clerkId }, update: {}, create: { clerkId } });
  if(user.deletedAt)throw new HttpError(403,'Account is no longer active');
  return user;
}
export async function serializable<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
    catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2034' || attempt >= 3) throw error;
    }
  }
}
export async function rateLimit(owner: string, action: string, limit: number, windowSeconds = 60) {
  const window = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `${owner}:${action}:${window}`;
  const expiry = new Date((window + 2) * windowSeconds * 1000);
  const rows = await prisma.$queryRaw<{count: number}[]>`
    INSERT INTO "RateLimit" ("key", "count", "expiresAt") VALUES (${key}, 1, ${expiry})
    ON CONFLICT ("key") DO UPDATE SET "count" = "RateLimit"."count" + 1 RETURNING "count"`;
  if (rows[0].count > limit) throw new HttpError(429, 'Too many requests. Please try again later.');
}
