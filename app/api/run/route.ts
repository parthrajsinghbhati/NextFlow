import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PrismaClient } from '@prisma/client';
import { runLlmNode } from '@/trigger/llmTask';
import { cropImageNode } from '@/trigger/cropTask';
import { extractFrameNode } from '@/trigger/extractFrameTask';

const prisma = new PrismaClient();

export async function POST(req: Request) {
  const { userId } = await auth();
  
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const { workflowId, scope, nodeIds, nodes, edges } = await req.json();

    // In a real app we'd verify the workflow belongs to the user
    let user = await prisma.user.findUnique({ where: { clerkId: userId } });
    if (!user) {
      user = await prisma.user.create({ data: { clerkId: userId, email: `${userId}@example.com` } });
    }

    let actualWorkflowId = workflowId;
    if (workflowId === 'default') {
      // Find or create a default workflow for the sake of the exercise
      let wf = await prisma.workflow.findFirst({ where: { userId: user.id } });
      if (!wf) {
        wf = await prisma.workflow.create({ data: { name: "Default Workflow", userId: user.id } });
      }
      actualWorkflowId = wf.id;
    }

    const run = await prisma.workflowRun.create({
      data: {
        workflowId: actualWorkflowId,
        status: "running",
      }
    });

    // Execute logic asynchronously
    // In production, you'd send this to a queue or Trigger.dev orchestration task.
    // For this exercise, we will execute it in the background of this route or await it if Vercel allows.
    // We will await it here for simplicity.
    
    // Build DAG
    const adjList = new Map<string, string[]>();
    const inDegree = new Map<string, number>();
    
    // Initialize
    nodes.forEach((n: any) => {
      adjList.set(n.id, []);
      inDegree.set(n.id, 0);
    });

    edges.forEach((e: any) => {
      adjList.get(e.source)?.push(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
    });

    // We need to resolve node data dynamically because outputs become inputs
    const nodeState = new Map<string, any>(nodes.map((n: any) => [n.id, n.data]));

    // Kahn's algorithm tailored for execution
    const queue: string[] = [];
    nodes.forEach((n: any) => {
      if (inDegree.get(n.id) === 0) queue.push(n.id);
    });

    const executeNode = async (nodeId: string) => {
      const node = nodes.find((n: any) => n.id === nodeId);
      if (!node) return;

      const data = nodeState.get(nodeId);

      // Create execution record
      const execRecord = await prisma.nodeExecution.create({
        data: {
          runId: run.id,
          nodeId: node.id,
          nodeType: node.type,
          status: "running",
          inputData: data,
          startedAt: new Date(),
        }
      });

      try {
        let outputData = null;

        if (node.type === 'llm') {
          const result = await runLlmNode.triggerAndWait({
            model: data.model || 'gemini-1.5-flash',
            systemPrompt: data.system_prompt,
            userMessage: data.user_message,
            imageUrls: data.images ? [data.images] : [] // Assuming single image for simplicity or handling multiple
          });
          outputData = result.output;
        } else if (node.type === 'cropImage') {
          const result = await cropImageNode.triggerAndWait({
            imageUrl: data.image_url,
            xPercent: data.x_percent || 0,
            yPercent: data.y_percent || 0,
            widthPercent: data.width_percent || 100,
            heightPercent: data.height_percent || 100,
          });
          outputData = { image_url: result.outputUrl }; // Output is typically just passed as `output` but depending on edges
        } else if (node.type === 'extractFrame') {
          const result = await extractFrameNode.triggerAndWait({
            videoUrl: data.video_url,
            timestamp: data.timestamp || 0,
          });
          outputData = { image_url: result.outputUrl };
        } else {
          // Mock successful execution for simpler nodes
          await new Promise(r => setTimeout(r, 500));
          outputData = data;
        }

        await prisma.nodeExecution.update({
          where: { id: execRecord.id },
          data: { status: "completed", outputData, completedAt: new Date() }
        });

        // Pass output to connected nodes
        const edgesFromNode = edges.filter((e: any) => e.source === nodeId);
        for (const edge of edgesFromNode) {
          const targetId = edge.target;
          const targetHandle = edge.targetHandle;
          
          let outVal = outputData;
          if (outputData && outputData.output) outVal = outputData.output;
          else if (outputData && outputData.image_url) outVal = outputData.image_url;
          else if (typeof outputData === 'string') outVal = outputData;

          const targetState = nodeState.get(targetId);
          nodeState.set(targetId, { ...targetState, [targetHandle]: outVal });
        }

      } catch (err: any) {
        await prisma.nodeExecution.update({
          where: { id: execRecord.id },
          data: { status: "failed", error: err.message, completedAt: new Date() }
        });
        throw err;
      }
    };

    // Note: To truly handle it in background on Vercel without blocking the response,
    // we should use `waitUntil` or another orchestration tool.
    // For this prompt, we'll process it and return the run ID.
    // We'll process synchronously to complete the workflow.
    
    const processQueue = async () => {
      while (queue.length > 0) {
        const batch = [...queue];
        queue.length = 0; // clear queue

        // Execute batch in parallel
        await Promise.all(batch.map(async (nodeId) => {
          // If scope applies, check if we should run it
          if ((scope === 'full') || (scope === 'selected' && nodeIds.includes(nodeId)) || (scope === 'single' && nodeIds.includes(nodeId))) {
            await executeNode(nodeId);
          }

          const neighbors = adjList.get(nodeId) || [];
          for (const neighbor of neighbors) {
            const currentDegree = inDegree.get(neighbor) || 0;
            inDegree.set(neighbor, currentDegree - 1);
            if (inDegree.get(neighbor) === 0) {
              queue.push(neighbor);
            }
          }
        }));
      }

      await prisma.workflowRun.update({
        where: { id: run.id },
        data: { status: "completed" }
      });
    };

    // Fire and forget (in a real scenario, this might be terminated early by Vercel)
    processQueue().catch(err => {
      console.error("Workflow failed", err);
      prisma.workflowRun.update({
        where: { id: run.id },
        data: { status: "failed" }
      });
    });

    return NextResponse.json({ runId: run.id });
  } catch (error) {
    console.error("Error starting run", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
