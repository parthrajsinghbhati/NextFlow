import { auth } from '@clerk/nextjs/server';
import { setTimeout as delay } from 'node:timers/promises';
import { prisma } from '@/lib/prisma';
import { apiError, HttpError } from '@/lib/http';
import {privateMediaResponse} from '@/lib/assetReferences';
import {scheduleRun} from '@/lib/workflow/dispatch';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=300;
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}) {
  const {userId}=await auth(); if(!userId) return new Response('Unauthorized',{status:401});
  try {
    const {id}=await params;
    let after=Number(new URL(req.url).searchParams.get('after') || req.headers.get('last-event-id') || 0);
    if(!Number.isSafeInteger(after)||after<0||after>2147483647) throw new HttpError(400,'Invalid event cursor');
    const run=await prisma.workflowRun.findFirst({where:{id,workflow:{user:{clerkId:userId,deletedAt:null}}},select:{id:true,status:true,leaseExpiresAt:true}});
    if(!run) throw new HttpError(404,'Run not found');
    // A reconnect can pick up a pending dispatch, but never replays a running provider call.
    if(run.status==='pending'||(run.status==='running'&&(!run.leaseExpiresAt||run.leaseExpiresAt<=new Date()))) scheduleRun(id);
    if(new URL(req.url).searchParams.get('poll')==='1') {
      const rows=await prisma.runEvent.findMany({where:{runId:id,id:{gt:after}},orderBy:{id:'asc'},take:100});
      const events: {id?:number;event:string;data:unknown}[]=await privateMediaResponse(rows.map(row=>({id:row.id,event:row.event,data:row.payload})),userId);
      // Legacy terminal runs have no completion event. Never infer completion from an empty batch.
      if(!rows.length) {
        const current=await prisma.workflowRun.findUnique({where:{id},select:{status:true,error:true}});
        if(current&&!['pending','running'].includes(current.status))events.push({event:'complete',data:{runId:id,status:current.status,error:current.error}});
      }
      return Response.json({events,more:rows.length===100},{headers:{'Cache-Control':'private, no-store'}});
    }
    const encoder=new TextEncoder(); const abort=new AbortController();
    const signal=AbortSignal.any([req.signal,abort.signal]);
    const stream=new ReadableStream({
      async start(controller) {
        const until=Date.now()+25_000;
        try {
          while(Date.now()<until&&!signal.aborted) {
            const events=await prisma.runEvent.findMany({where:{runId:id,id:{gt:after}},orderBy:{id:'asc'},take:100});
            for(const event of events) {
              if(signal.aborted) return;
              controller.enqueue(encoder.encode(`id: ${event.id}\nevent: ${event.event}\ndata: ${JSON.stringify(await privateMediaResponse(event.payload,userId))}\n\n`));
              after=event.id;
              if(event.event==='complete') return;
            }
            if(events.length===100) continue;
            const current=await prisma.workflowRun.findUnique({where:{id},select:{status:true,error:true}});
            if(!current) return;
            // Legacy runs may have no events. A terminal state always ends observation.
            if(!['pending','running'].includes(current.status)) {
              const remaining=await prisma.runEvent.count({where:{runId:id,id:{gt:after}}});
              if(remaining) continue;
              controller.enqueue(encoder.encode(`event: complete\ndata: ${JSON.stringify({runId:id,status:current.status,error:current.error})}\n\n`));return;
            }
            controller.enqueue(encoder.encode(': heartbeat\n\n'));
            await delay(1000,undefined,{signal});
          }
        } catch(error) {if(!signal.aborted) controller.error(error);}
        finally {if(!signal.aborted) {try{controller.close();}catch{ /* already errored */ }}}
      },cancel(){abort.abort();},
    });
    return new Response(stream,{headers:{'Content-Type':'text/event-stream','Cache-Control':'private, no-store','X-Accel-Buffering':'no'}});
  } catch(error){return apiError(error);}
}
