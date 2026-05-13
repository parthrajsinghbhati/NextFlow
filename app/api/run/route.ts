import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

// Resolve ffmpeg binary at runtime
const getFFmpegPath = () => {
  // Try the standard node_modules path
  const standardPath = path.join(process.cwd(), 'node_modules', 'ffmpeg-static', 'ffmpeg');
  if (fs.existsSync(standardPath)) return standardPath;
  
  // Try to find it in the current file's relative node_modules (common on Vercel)
  try {
    const ffmpegStatic = require('ffmpeg-static');
    if (ffmpegStatic) return ffmpegStatic;
  } catch (e) {}

  return 'ffmpeg'; // Fallback to system ffmpeg
};

ffmpeg.setFfmpegPath(getFFmpegPath());

const prisma = new PrismaClient();

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Parse a base64 data URL into a Buffer. Returns null if it's not a data URL. */
function dataUrlToBuffer(dataUrl: string): { buffer: Buffer; mimeType: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { buffer: Buffer.from(match[2], 'base64'), mimeType: match[1] };
}

/** Convert a Buffer to a base64 data URL. */
function bufferToDataUrl(buffer: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${buffer.toString('base64')}`;
}

/** Fetch a remote URL and return its buffer + mime type. */
async function fetchBuffer(url: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const arrayBuffer = await res.arrayBuffer();
  const mimeType = res.headers.get('content-type') || 'application/octet-stream';
  return { buffer: Buffer.from(arrayBuffer), mimeType };
}

/** Crop an image (base64 data URL or http URL) and return a base64 data URL. */
async function cropImage(
  imageUrl: string,
  xPercent: number,
  yPercent: number,
  widthPercent: number,
  heightPercent: number
): Promise<string> {
  let buffer: Buffer;
  let mimeType: string;

  const parsed = dataUrlToBuffer(imageUrl);
  if (parsed) {
    buffer  = parsed.buffer;
    mimeType = parsed.mimeType;
  } else if (imageUrl.startsWith('http')) {
    const fetched = await fetchBuffer(imageUrl);
    buffer   = fetched.buffer;
    mimeType = fetched.mimeType;
  } else {
    throw new Error('Unsupported image URL format');
  }

  const img     = sharp(buffer);
  const meta    = await img.metadata();
  const w       = meta.width  || 800;
  const h       = meta.height || 600;

  const left   = Math.round(w * (xPercent     / 100));
  const top    = Math.round(h * (yPercent     / 100));
  const width  = Math.round(w * (widthPercent / 100));
  const height = Math.round(h * (heightPercent / 100));

  const cropped = await img
    .extract({ left, top, width: Math.max(1, width), height: Math.max(1, height) })
    .toBuffer();

  return bufferToDataUrl(cropped, 'image/jpeg');
}

/** Extract a frame from a video URL at the given timestamp and return a base64 data URL. */
async function extractFrame(videoUrl: string, timestamp: string | number): Promise<string> {
  const tmpDir     = os.tmpdir();
  const outputPath = path.join(tmpDir, `${uuidv4()}.jpg`);

  // Resolve the actual input path — for local /uploads/ files use the file directly (no tmp copy)
  let inputPath: string;
  let tmpInputCreated = false;

  if (videoUrl.startsWith('/')) {
    // Local file served from public/
    inputPath = path.join(process.cwd(), 'public', videoUrl);
    if (!fs.existsSync(inputPath)) {
      throw new Error(`Video file not found on server: ${videoUrl}`);
    }
  } else if (videoUrl.startsWith('data:')) {
    const parsed = dataUrlToBuffer(videoUrl);
    if (!parsed) throw new Error('Invalid video data URL');
    inputPath = path.join(tmpDir, `${uuidv4()}.mp4`);
    fs.writeFileSync(inputPath, parsed.buffer);
    tmpInputCreated = true;
  } else if (videoUrl.startsWith('http')) {
    // Pass URL directly to FFmpeg (supports streaming/seeking via HTTP Range)
    inputPath = videoUrl;
  } else {
    throw new Error('Unsupported video URL format for frame extraction');
  }

  // Parse timestamp — stored as seconds (number) by the time picker, or legacy string "MM:SS"
  const tsRaw = String(timestamp ?? 0).trim();
  let tsSeconds: number;
  if (typeof timestamp === 'number') {
    tsSeconds = Math.max(0, timestamp);
  } else if (tsRaw.includes(':')) {
    // "MM:SS" or "HH:MM:SS"
    const parts = tsRaw.split(':').map(Number);
    tsSeconds = parts.length === 3
      ? (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0)
      : (parts[0] || 0) * 60 + (parts[1] || 0);
  } else if (tsRaw.endsWith('%')) {
    tsSeconds = Math.max(0, parseFloat(tsRaw) / 100);
  } else {
    tsSeconds = Math.max(0, parseFloat(tsRaw) || 0);
  }

  // Use seekInput + frames(1) + explicit output — far more reliable than .screenshots()
  await new Promise<void>((resolve, reject) => {
    ffmpeg(inputPath)
      .seekInput(tsSeconds)
      .frames(1)
      .format('image2')
      .output(outputPath)
      .on('end', () => resolve())
      .on('error', (err: Error) => reject(new Error(`FFmpeg: ${err.message}`)))
      .run();
  });

  if (!fs.existsSync(outputPath)) {
    throw new Error('FFmpeg ran but produced no output file');
  }

  const frameBuffer = fs.readFileSync(outputPath);
  const result = bufferToDataUrl(frameBuffer, 'image/jpeg');

  // Cleanup temp files only
  if (tmpInputCreated && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
  if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);

  return result;
}


/** Extract scalar output value from a node. */
function extractNodeOutput(nodeType: string, data: any): any {
  switch (nodeType) {
    case 'text':         return data.text        ?? '';
    case 'uploadImage':  return data.image_url   ?? '';
    case 'uploadVideo':  return data.video_url   ?? '';
    case 'llm':          return data.output      ?? '';
    case 'cropImage':    return data.output      ?? data.image_url ?? '';
    case 'extractFrame': return data.output      ?? '';
    default:
      return data.output ?? data.text ?? data.image_url ?? data.video_url ?? '';
  }
}

/** Propagate a value from source → downstream nodes via edges. */
function propagateOutput(nodeId: string, outputVal: any, edges: any[], nodeState: Map<string, any>) {
  for (const edge of edges.filter((e: any) => e.source === nodeId)) {
    const targetState  = nodeState.get(edge.target) ?? {};
    const handle       = edge.targetHandle;

    if (handle === 'images') {
      const existing = targetState[handle];
      if (Array.isArray(existing)) {
        nodeState.set(edge.target, { ...targetState, [handle]: [...existing, outputVal] });
      } else if (existing) {
        nodeState.set(edge.target, { ...targetState, [handle]: [existing, outputVal] });
      } else {
        nodeState.set(edge.target, { ...targetState, [handle]: [outputVal] });
      }
    } else {
      nodeState.set(edge.target, { ...targetState, [handle]: outputVal });
    }
  }
}

// ── Route handler ─────────────────────────────────────────────────────────────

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
      // Verify this workflow belongs to the user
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

    // ── Build DAG ──────────────────────────────────────────────────────────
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

    // ── Execute a single node ──────────────────────────────────────────────
    const executeNode = async (nodeId: string) => {
      const node = nodes.find((n: any) => n.id === nodeId);
      if (!node) return;
      const data = nodeState.get(nodeId) ?? {};

      const execRecord = await prisma.nodeExecution.create({
        data: { runId: run.id, nodeId: node.id, nodeType: node.type, status: 'running', inputData: data, startedAt: new Date() },
      });

      try {
        let outputVal: any = null;

        // ── LLM via Groq (or Pollinations image gen) ──────────────────────
        if (node.type === 'llm') {
          const systemPrompt = (data.system_prompt as string) || 'You are a helpful assistant.';
          const userMessage  = (data.user_message  as string) || 'Hello';
          const model        = (data.model         as string) || 'llama-3.1-8b-instant';

          // ── Image Gen branch (Pollinations.ai — free, no key) ────────────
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

          // ── Groq branch ───────────────────────────────────────────────────
          const imagesRaw = data.images;

          const imageList: string[] = Array.isArray(imagesRaw)
            ? imagesRaw.filter(Boolean)
            : imagesRaw ? [String(imagesRaw)] : [];

          // Vision models: pass ALL image URLs (https:// Cloudinary or base64) as image_url blocks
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
            // Text-only model — mention URLs in text so user knows images were passed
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

          } // end Groq else block


        // ── Crop Image via Sharp ──────────────────────────────────────────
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

        // ── Extract Frame via FFmpeg ───────────────────────────────────────
        } else if (node.type === 'extractFrame') {
          const videoUrl = (data.video_url as string) || '';
          if (!videoUrl) throw new Error('No video connected to Extract Frame node. Connect an Upload Video node first.');

          outputVal = await extractFrame(videoUrl, data.timestamp ?? 0);

        // ── Image Generation via Pollinations.ai (free, no API key) ──────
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

        // ── Pass-through for all other node types ─────────────────────────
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

    // ── Topological execution: parallel within each level ─────────────────
    // Nodes in the same topological batch have no dependencies on each other,
    // so they are safe to run concurrently via Promise.all.
    const processQueue = async () => {
      let anyFailed = false;
      while (queue.length > 0) {
        const batch = [...queue];
        queue.length = 0;

        // Run all nodes in this batch in parallel
        await Promise.all(batch.map(async (nodeId) => {
          const inScope = nodeIds.includes(nodeId);

          if (inScope) {
            await executeNode(nodeId);
            // Check if this node errored
            const ns = nodeState.get(nodeId);
            if (ns?.executionState === 'error') anyFailed = true;
          } else {
            const node = nodes.find((n: any) => n.id === nodeId);
            propagateOutput(nodeId, extractNodeOutput(node?.type ?? '', nodeState.get(nodeId) ?? {}), edges, nodeState);
          }
        }));

        // After parallel batch completes, update in-degrees for next wave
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
