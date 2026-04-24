import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';

const prisma = new PrismaClient();

const workflowSchema = z.object({
  name: z.string().min(1),
  nodes: z.array(z.any()),
  edges: z.array(z.any()),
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
    orderBy: {
      createdAt: 'desc'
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
    const { name, nodes, edges } = workflowSchema.parse(body);

    // Ensure user exists
    let user = await prisma.user.findUnique({ where: { clerkId: userId } });
    if (!user) {
      // In a real app this might be handled via webhooks
      user = await prisma.user.create({
        data: {
          clerkId: userId,
          email: `${userId}@example.com`, // Placeholder, usually you'd get this from Clerk
        }
      });
    }

    const workflow = await prisma.workflow.create({
      data: {
        name,
        userId: user.id,
      }
    });

    return NextResponse.json(workflow);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return new NextResponse(JSON.stringify(error.issues), { status: 400 });
    }
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
