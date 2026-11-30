import { timingSafeEqual } from 'node:crypto';
import { maintainAssets } from '@/lib/maintenance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response('Maintenance is not configured', { status: 503 });
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(req.headers.get('authorization') || '');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return new Response('Unauthorized', { status: 401 });
  }
  try {
    return Response.json(await maintainAssets(), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Maintenance failed; retry later' }, { status: 503 });
  }
}
