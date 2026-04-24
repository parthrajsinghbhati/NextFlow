import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET() {
  const { userId } = await auth();
  
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const runs = await prisma.workflowRun.findMany({
    where: {
      workflow: {
        user: {
          clerkId: userId
        }
      }
    },
    include: {
      executions: true
    },
    orderBy: {
      createdAt: 'desc'
    },
    take: 50 // Limit to last 50 runs for performance
  });

  return NextResponse.json(runs);
}
