import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const { userId } = await auth();
  
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const workflow = await prisma.workflow.findUnique({
    where: {
      id: params.id,
      user: {
        clerkId: userId
      }
    },
    include: {
      runs: {
        orderBy: {
          createdAt: 'desc'
        },
        take: 10
      }
    }
  });

  if (!workflow) {
    return new NextResponse("Not Found", { status: 404 });
  }

  return NextResponse.json(workflow);
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const { userId } = await auth();
  
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const body = await req.json();
    const { name } = body; // Simplified for this example, usually nodes/edges are saved too

    const workflow = await prisma.workflow.update({
      where: {
        id: params.id,
        user: {
          clerkId: userId
        }
      },
      data: {
        name,
      }
    });

    return NextResponse.json(workflow);
  } catch (error) {
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const { userId } = await auth();
  
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    await prisma.workflow.delete({
      where: {
        id: params.id,
        user: {
          clerkId: userId
        }
      }
    });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
