import { after } from 'next/server';
import { claimRun, processRun, recoverExpiredRuns } from './jobs';

/** Call only after authorizing this run's owner. No external worker or self-fetch. */
export function scheduleRun(id: string) {
  after(async () => {
    try {
      await recoverExpiredRuns(id);
      const claim = await claimRun(id);
      if (claim) await processRun(claim.id, claim.owner);
    } catch {
      // The persisted row remains observable/recoverable. Do not log provider data.
      console.error('Run dispatch failed; reconnect to inspect or retry dispatch', { runId: id });
    }
  });
}
