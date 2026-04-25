import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';

const prisma = new PrismaClient();

const workflowSchema = z.object({
  name: z.string().min(1),
});

export async function GET() {
  const { userId } = await auth();
  
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const workflows = await prisma.workflow.findMany({
    where: {
      user: {
        clerkId: userId
      }
    },
    select: {
      id: true,
      name: true,
      updatedAt: true,
      thumbnail: true,
    },
    orderBy: {
      updatedAt: 'desc'
    }
  });

  return NextResponse.json(workflows);
}

export async function POST(req: Request) {
  const { userId } = await auth();
  
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const body = await req.json();
    const { name } = workflowSchema.parse(body);

    // Ensure user exists
    let user = await prisma.user.findUnique({ where: { clerkId: userId } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          clerkId: userId,
          email: `${userId}@example.com`,
        }
      });
    }

    const workflow = await prisma.workflow.create({
      data: {
        name,
        userId: user.id,
        nodes: [],
        edges: [],
      }
    });

    return NextResponse.json({ id: workflow.id });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return new NextResponse(JSON.stringify(error.issues), { status: 400 });
    }
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
