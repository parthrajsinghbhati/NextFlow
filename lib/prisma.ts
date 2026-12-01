import { PrismaClient } from "@prisma/client";

const globalForPrisma = global as unknown as { prisma: PrismaClient };

export const prisma = globalForPrisma.prisma || new PrismaClient({
  // Allow bounded headroom for remote admission and cancellation transactions.
  transactionOptions: { maxWait: 5_000, timeout: 15_000 },
});

// Fluid Compute can load multiple route bundles into the same warm process.
globalForPrisma.prisma = prisma;
