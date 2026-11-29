import { setTimeout as delay } from 'node:timers/promises';
import { prisma } from '../lib/prisma';
import { claimRun, processRun, recoverExpiredRuns } from '../lib/workflow/jobs';
const shutdown = new AbortController();
process.once('SIGINT',()=>shutdown.abort());
process.once('SIGTERM',()=>shutdown.abort());
async function main() {
  console.log('NextFlow worker started');
  let recoveryAt = 0;
  while(!shutdown.signal.aborted) {
    try {
      if(Date.now()-recoveryAt>15_000) {await recoverExpiredRuns();recoveryAt=Date.now();}
      const job = await claimRun();
      if(job) await processRun(job.id,job.owner,shutdown.signal);
      else await delay(1000,undefined,{signal:shutdown.signal});
    } catch(error) {
      if(shutdown.signal.aborted) break;
      console.error('Worker operation failed',error);
      await delay(1000);
    }
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
