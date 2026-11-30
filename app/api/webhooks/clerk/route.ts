import type { NextRequest } from 'next/server';
import { verifyWebhook } from '@clerk/nextjs/webhooks';
import { eraseAccount } from '@/lib/accounts';
import { apiError } from '@/lib/http';

export async function POST(req: NextRequest) {
  if(!process.env.CLERK_WEBHOOK_SIGNING_SECRET)return new Response('Webhook is not configured',{status:503});
  let event: Awaited<ReturnType<typeof verifyWebhook>>;
  try { event = await verifyWebhook(req); }
  catch { return new Response('Invalid webhook signature',{status:400}); }
  try {
    if(event.type==='user.deleted'&&event.data.id)await eraseAccount(event.data.id);
    return new Response(null,{status:204});
  }catch(error){return apiError(error);}
}
