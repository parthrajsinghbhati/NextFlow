import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse('Unauthorized', { status: 401 });

  const { searchParams } = new URL(req.url);
  const workflowId = searchParams.get('workflowId');

  const runs = await prisma.workflowRun.findMany({
    where: {
      workflow: {
        user: { clerkId: userId },
        // Filter by specific workflow if provided
        ...(workflowId ? { id: workflowId } : {}),
      },
    },
    include: { executions: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return NextResponse.json(runs);
}
