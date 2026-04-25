import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { createWriteStream, existsSync, appendFileSync, readFileSync, unlinkSync } from 'fs';
import { mkdir } from 'fs/promises';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

export const maxDuration = 120;

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse('Unauthorized', { status: 401 });

  try {
    if (!req.body) return new NextResponse('No request body', { status: 400 });

    // ── Metadata from headers ──────────────────────────────────────────────
    const fileNameHeader = req.headers.get('x-file-name');
    const contentType    = req.headers.get('content-type') || 'application/octet-stream';
    const fileId         = req.headers.get('x-file-id')    || uuidv4();
    const chunkIndex     = parseInt(req.headers.get('x-chunk-index') || '0', 10);
    const chunkTotal     = parseInt(req.headers.get('x-chunk-total') || '1', 10);

    const originalName = fileNameHeader ? decodeURIComponent(fileNameHeader) : `upload.bin`;
    const extFromName  = originalName.split('.').pop()?.toLowerCase() || '';
    const extFromMime: Record<string, string> = {
      'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
      'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/x-m4v': 'm4v',
    };
    const ext      = extFromName || extFromMime[contentType] || 'bin';
    const filename = `${fileId}.${ext}`;

    const uploadDir = path.join(process.cwd(), 'public', 'uploads');
    const tmpDir    = path.join(uploadDir, 'tmp');
    if (!existsSync(uploadDir)) await mkdir(uploadDir, { recursive: true });
    if (!existsSync(tmpDir))    await mkdir(tmpDir,    { recursive: true });

    // ── Save incoming chunk to disk via streaming ──────────────────────────
    const chunkPath = path.join(tmpDir, `${fileId}-chunk-${chunkIndex}`);
    const nodeReadable = Readable.fromWeb(req.body as Parameters<typeof Readable.fromWeb>[0]);
    await pipeline(nodeReadable, createWriteStream(chunkPath));

    // ── If this is the LAST chunk, assemble the final file ─────────────────
    if (chunkIndex === chunkTotal - 1) {
      const finalPath = path.join(uploadDir, filename);

      // Append chunks in order
      for (let i = 0; i < chunkTotal; i++) {
        const cp = path.join(tmpDir, `${fileId}-chunk-${i}`);
        // Retry up to 5x in case a previous chunk arrived slightly later
        for (let retry = 0; retry < 5; retry++) {
          if (existsSync(cp)) break;
          await new Promise(r => setTimeout(r, 200));
        }
        if (!existsSync(cp)) {
          return new NextResponse(`Missing chunk ${i}`, { status: 400 });
        }
        appendFileSync(finalPath, readFileSync(cp));
        unlinkSync(cp);
      }

      return NextResponse.json({ url: `/uploads/${filename}`, done: true });
    }

    // Intermediate chunk received successfully — client will send the next one
    return NextResponse.json({ done: false, chunkIndex });

  } catch (err: any) {
    console.error('[upload] error:', err);
    return new NextResponse(err.message || 'Upload failed', { status: 500 });
  }
}
