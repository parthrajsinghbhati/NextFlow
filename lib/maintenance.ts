import { cleanupOneAsset, privatizeOneLegacyAsset } from './assetMaintenance';
import { recoverExpiredRuns } from './workflow/jobs';

/** Bounded upkeep in the same Vercel project; concurrent calls use asset leases. */
export async function maintainAssets() {
  await recoverExpiredRuns();
  const signal = AbortSignal.timeout(240_000);
  const until = Date.now() + 180_000;
  let deleted = 0, converted = 0;
  for (let count = 0; count < 50 && Date.now() < until && !signal.aborted; count++) {
    const removed = await cleanupOneAsset(signal);
    const migrated = !signal.aborted && Date.now() < until && await privatizeOneLegacyAsset(signal);
    if (removed) deleted++;
    if (migrated) converted++;
    if (!removed && !migrated) break;
  }
  return { deleted, converted };
}
