import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PrismaClient } from '@prisma/client';
import { cropImage, extractFrame, extractNodeOutput, propagateOutput } from '@/lib/nodeExecutors';

const prisma = new PrismaClient();






export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse('Unauthorized', { status: 401 });

  try {
    const { workflowId, scope, nodeIds, nodes, edges } = await req.json();

    let user = await prisma.user.findUnique({ where: { clerkId: userId } });
    if (!user) {
      user = await prisma.user.create({ data: { clerkId: userId, email: `${userId}@example.com` } });
    }

    let actualWorkflowId = workflowId;
    if (!workflowId || workflowId === 'default') {
      let wf = await prisma.workflow.findFirst({ where: { userId: user.id } });
      if (!wf) {
        wf = await prisma.workflow.create({ data: { name: 'Default Workflow', userId: user.id } });
      }
      actualWorkflowId = wf.id;
    } else {

      const wf = await prisma.workflow.findFirst({ where: { id: workflowId, userId: user.id } });
      if (!wf) {
        let fallback = await prisma.workflow.findFirst({ where: { userId: user.id } });
        if (!fallback) {
          fallback = await prisma.workflow.create({ data: { name: 'Default Workflow', userId: user.id } });
        }
        actualWorkflowId = fallback.id;
      }
    }

    const run = await prisma.workflowRun.create({
      data: {
        workflowId: actualWorkflowId,
        status: 'running',
        snapshotNodes: nodes,
        snapshotEdges: edges,
      },
    });


    const adjList  = new Map<string, string[]>();
    const inDegree = new Map<string, number>();
    nodes.forEach((n: any) => { adjList.set(n.id, []); inDegree.set(n.id, 0); });
    edges.forEach((e: any) => {
      adjList.get(e.source)?.push(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
    });

    const nodeState = new Map<string, any>(nodes.map((n: any) => [n.id, { ...n.data }]));
    const queue: string[] = [];
    nodes.forEach((n: any) => { if (inDegree.get(n.id) === 0) queue.push(n.id); });


    const executeNode = async (nodeId: string) => {
      const node = nodes.find((n: any) => n.id === nodeId);
      if (!node) return;
      const data = nodeState.get(nodeId) ?? {};

      const execRecord = await prisma.nodeExecution.create({
        data: { runId: run.id, nodeId: node.id, nodeType: node.type, status: 'running', inputData: data, startedAt: new Date() },
      });

      try {
        let outputVal: any = null;


        if (node.type === 'llm') {
          const systemPrompt = (data.system_prompt as string) || 'You are a helpful assistant.';
          const userMessage  = (data.user_message  as string) || 'Hello';
          const model        = (data.model         as string) || 'llama-3.1-8b-instant';


          if (model === 'pollinations-flux') {
            const prompt = userMessage;
            if (!prompt || prompt === 'Hello') throw new Error('Connect a Text node to the Prompt handle and enter an image description.');
            const imgW = (data.img_width  as number) || 512;
            const imgH = (data.img_height as number) || 512;
            const encoded = encodeURIComponent(prompt);
            const polUrl = `https://image.pollinations.ai/prompt/${encoded}?width=${imgW}&height=${imgH}&model=flux&nologo=true&seed=${Date.now()}`;
            const imgRes = await fetch(polUrl, { signal: AbortSignal.timeout(60_000) });
            if (!imgRes.ok) throw new Error(`Pollinations API error: ${imgRes.status}`);
            const imgBuf = Buffer.from(await imgRes.arrayBuffer());
            outputVal = `data:image/jpeg;base64,${imgBuf.toString('base64')}`;
          } else {


          const imagesRaw = data.images;

          const imageList: string[] = Array.isArray(imagesRaw)
            ? imagesRaw.filter(Boolean)
            : imagesRaw ? [String(imagesRaw)] : [];


          const VISION_MODELS = new Set([
            'meta-llama/llama-4-scout-17b-16e-instruct',
          ]);

          const allImages = [...new Set(imageList.filter(u => u.startsWith('data:image/') || u.startsWith('http')))].slice(0, 5);
          const isVisionModel = VISION_MODELS.has(model);
          const hasImages = allImages.length > 0 && isVisionModel;

          let groqBody: any;
          if (hasImages) {
            const userContent: any[] = [];
            if (userMessage) userContent.push({ type: 'text', text: userMessage });
            for (const imgUrl of allImages) {
              userContent.push({ type: 'image_url', image_url: { url: imgUrl } });
            }
            groqBody = {
              model,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user',   content: userContent  },
              ],
            };
          } else {

            let finalUserMessage = userMessage;
            if (imageList.length > 0) {
              finalUserMessage += `\n\n[Note: images were provided but this model cannot see them. Switch to Llama 4 Scout 17B for vision.]`;
            }
            groqBody = {
              model,
              messages: [
                { role: 'system', content: systemPrompt     },
                { role: 'user',   content: finalUserMessage },
              ],
            };
          }

          const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(groqBody),
          });

          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Groq API error (${response.status}): ${errText}`);
          }
          const resData = await response.json();
          outputVal = resData.choices[0].message.content;

          }



        } else if (node.type === 'cropImage') {
          const imageUrl = (data.image_url as string) || '';
          if (!imageUrl) throw new Error('No image connected to Crop node. Connect an Upload Image node first.');

          outputVal = await cropImage(
            imageUrl,
            data.x_percent      ?? 0,
            data.y_percent      ?? 0,
            data.width_percent  ?? 100,
            data.height_percent ?? 100
          );


        } else if (node.type === 'extractFrame') {
          const videoUrl = (data.video_url as string) || '';
          if (!videoUrl) throw new Error('No video connected to Extract Frame node. Connect an Upload Video node first.');

          outputVal = await extractFrame(videoUrl, data.timestamp ?? 0);


        } else if (node.type === 'imageGen') {
          const prompt = (data.prompt as string) || (data.inline_prompt as string) || '';
          if (!prompt) throw new Error('No prompt provided. Type a prompt or connect a Text node to the Prompt handle.');

          const imgW = (data.width  as number) || 512;
          const imgH = (data.height as number) || 512;

          const encoded = encodeURIComponent(prompt);
          const url = `https://image.pollinations.ai/prompt/${encoded}?width=${imgW}&height=${imgH}&model=flux&nologo=true&seed=${Date.now()}`;

          const imgRes = await fetch(url, { signal: AbortSignal.timeout(60_000) });
          if (!imgRes.ok) throw new Error(`Pollinations API error: ${imgRes.status}`);

          const imgBuf = Buffer.from(await imgRes.arrayBuffer());
          outputVal = `data:image/jpeg;base64,${imgBuf.toString('base64')}`;


        } else {
          outputVal = extractNodeOutput(node.type, data);
        }


        nodeState.set(nodeId, { ...data, executionState: 'success', output: outputVal, error: undefined });
        await prisma.nodeExecution.update({
          where: { id: execRecord.id },
          data: { status: 'completed', outputData: { output: outputVal }, completedAt: new Date() },
        });
        propagateOutput(nodeId, outputVal, edges, nodeState);

      } catch (err: any) {
        const errMsg = err?.message ?? 'Execution failed';
        nodeState.set(nodeId, { ...data, executionState: 'error', error: errMsg, output: undefined });
        await prisma.nodeExecution.update({
          where: { id: execRecord.id },
          data: { status: 'failed', error: errMsg, completedAt: new Date() },
        });
      }
    };



    const processQueue = async () => {
      let anyFailed = false;
      while (queue.length > 0) {
        const batch = [...queue];
        queue.length = 0;


        await Promise.all(batch.map(async (nodeId) => {
          const inScope = nodeIds.includes(nodeId);

          if (inScope) {
            await executeNode(nodeId);

            const ns = nodeState.get(nodeId);
            if (ns?.executionState === 'error') anyFailed = true;
          } else {
            const node = nodes.find((n: any) => n.id === nodeId);
            propagateOutput(nodeId, extractNodeOutput(node?.type ?? '', nodeState.get(nodeId) ?? {}), edges, nodeState);
          }
        }));


        for (const nodeId of batch) {
          for (const neighbour of adjList.get(nodeId) ?? []) {
            const deg = (inDegree.get(neighbour) ?? 0) - 1;
            inDegree.set(neighbour, deg);
            if (deg === 0) queue.push(neighbour);
          }
        }
      }
      await prisma.workflowRun.update({
        where: { id: run.id },
        data: { status: anyFailed ? 'failed' : 'completed' },
      });
    };

    try {
      await processQueue();
    } catch {
      await prisma.workflowRun.update({ where: { id: run.id }, data: { status: 'failed' } });
    }

    const finalNodes = Array.from(nodeState.entries()).map(([id, data]) => ({ id, data }));
    return NextResponse.json({ runId: run.id, finalNodes });

  } catch (error: any) {
    return new NextResponse(error.message ?? 'Internal Server Error', { status: 500 });
  }
}
