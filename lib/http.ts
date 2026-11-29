import { z } from 'zod';
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function readJson(req: Request, maxBytes = 512 * 1024): Promise<unknown> {
  if (!req.body) throw new HttpError(400, 'Request body required');
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new HttpError(413, 'Request is too large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new HttpError(400, 'Invalid JSON'); }
}
export function apiError(error: unknown): Response {
  if (error instanceof z.ZodError) return Response.json({ error: error.issues.map(i => i.message).join('; ') }, { status: 400 });
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
  console.error(error);
  return Response.json({ error: 'Internal server error' }, { status: 500 });
}
