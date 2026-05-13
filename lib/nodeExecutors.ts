import sharp from 'sharp';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

function dataUrlToBuffer(dataUrl: string): { buffer: Buffer; mimeType: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { buffer: Buffer.from(match[2], 'base64'), mimeType: match[1] };
}

function bufferToDataUrl(buffer: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${buffer.toString('base64')}`;
}

async function fetchBuffer(url: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const arrayBuffer = await res.arrayBuffer();
  const mimeType = res.headers.get('content-type') || 'application/octet-stream';
  return { buffer: Buffer.from(arrayBuffer), mimeType };
}

export async function cropImage(
  imageUrl: string,
  xPercent: number,
  yPercent: number,
  widthPercent: number,
  heightPercent: number
): Promise<string> {
  let buffer: Buffer;

  const parsed = dataUrlToBuffer(imageUrl);
  if (parsed) {
    buffer  = parsed.buffer;
  } else if (imageUrl.startsWith('http')) {
    const fetched = await fetchBuffer(imageUrl);
    buffer   = fetched.buffer;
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

export async function extractFrame(videoUrl: string, timestamp: string | number): Promise<string> {
  const tmpDir     = os.tmpdir();
  const outputPath = path.join(tmpDir, `${uuidv4()}.jpg`);

  let inputPath: string;
  let tmpInputCreated = false;

  if (videoUrl.startsWith('/')) {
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
    inputPath = videoUrl;
  } else {
    throw new Error('Unsupported video URL format for frame extraction');
  }

  const tsRaw = String(timestamp ?? 0).trim();
  let tsSeconds: number;
  if (typeof timestamp === 'number') {
    tsSeconds = Math.max(0, timestamp);
  } else if (tsRaw.includes(':')) {
    const parts = tsRaw.split(':').map(Number);
    tsSeconds = parts.length === 3
      ? (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0)
      : (parts[0] || 0) * 60 + (parts[1] || 0);
  } else if (tsRaw.endsWith('%')) {
    tsSeconds = Math.max(0, parseFloat(tsRaw) / 100);
  } else {
    tsSeconds = Math.max(0, parseFloat(tsRaw) || 0);
  }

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

  if (tmpInputCreated && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
  if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);

  return result;
}

export function extractNodeOutput(nodeType: string, data: any): any {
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

export function propagateOutput(nodeId: string, outputVal: any, edges: any[], nodeState: Map<string, any>) {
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
