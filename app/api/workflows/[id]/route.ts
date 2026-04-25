import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  const { id } = await params;
  
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const workflow = await prisma.workflow.findUnique({
      where: {
        id: id,
      }
    });

    if (!workflow) {
      return new NextResponse("Not Found", { status: 404 });
    }

    // Basic authorization
    const user = await prisma.user.findUnique({ where: { clerkId: userId } });
    if (!user || workflow.userId !== user.id) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    return NextResponse.json(workflow);
  } catch (error) {
    console.error(error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

// Shared update logic used by both PUT (manual save) and POST (sendBeacon auto-save on exit)
async function updateWorkflow(id: string, userId: string, body: { name?: string; nodes?: any; edges?: any; thumbnail?: string }) {
  const user = await prisma.user.findUnique({ where: { clerkId: userId } });
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  const existing = await prisma.workflow.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) return new NextResponse("Unauthorized", { status: 401 });

  const { name, nodes, edges, thumbnail } = body;
  const workflow = await prisma.workflow.update({
    where: { id },
    data: {
      name:      name      !== undefined ? name      : undefined,
      nodes:     nodes     !== undefined ? nodes     : undefined,
      edges:     edges     !== undefined ? edges     : undefined,
      thumbnail: thumbnail !== undefined ? thumbnail : undefined,
    },
  });
  return NextResponse.json(workflow);
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  const { id } = await params;
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  try {
    const body = await req.json();
    return await updateWorkflow(id, userId, body);
  } catch (error) {
    console.error(error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

// navigator.sendBeacon always fires POST — used for auto-save on page exit
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  const { id } = await params;
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  try {
    const body = await req.json();
    return await updateWorkflow(id, userId, body);
  } catch (error) {
    console.error(error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  const { id } = await params;
  
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const user = await prisma.user.findUnique({ where: { clerkId: userId } });
    if (!user) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    // Verify ownership
    const existing = await prisma.workflow.findUnique({ where: { id: id } });
    if (!existing || existing.userId !== user.id) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    await prisma.workflow.delete({
      where: {
        id: id,
      }
    });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error(error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
