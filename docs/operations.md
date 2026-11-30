# Operations and remaining work

## Before deployment

1. Back up the existing database. Rehearse baseline resolution and migration on a restored copy; the source changes do not apply migrations automatically.
2. Configure Clerk, Groq, and server-side Cloudinary credentials for both web and worker services. Disable the retired unsigned preset and restrict upload size/formats at the provider.
3. Run a supervised worker beside the web service. Verify text, image, video, cancellation, reconnect, and two-tab revision conflicts in staging.
4. Confirm model availability and provider access. The retained model catalog and Pollinations endpoint require live-provider verification.
5. Monitor pending job age, expired leases, failed nodes, provider errors, database connections, and spending. Alert when jobs stay pending without a worker.

## Data lifecycle

Workflow deletion cascades through runs, executions, and events. It does not remove Cloudinary assets because URLs may still be referenced by other workflows or historical runs. Media is currently public to anyone holding its delivery URL.

Account deletion synchronization and external asset garbage collection are still operational gaps. They must be implemented before offering account erasure or promising automatic media retention. A safe implementation should verify Clerk webhooks, mark an account disabled, stop its jobs, and enqueue idempotent Cloudinary deletion before removing asset records. Avoid deleting media that is still referenced by a draft or run snapshot.

Unregistered uploads can remain at Cloudinary after failed browser requests. Include these in provider-side retention reconciliation. Legacy base64 history also needs a separate, resumable asset migration if it should be retained.

## Reliability choices

Queued runs survive a process restart. A worker losing its lease is fenced from future writes; the recovery scan marks its active run failed. It does not replay provider calls with unknown billing outcomes. An explicit new run is the retry boundary.

The process-local engine supports bounded parallel nodes. Scale by starting additional worker processes; atomic `FOR UPDATE SKIP LOCKED` claims assign distinct jobs. The PostgreSQL integration suite checks claim and transaction behavior; PGlite's single-connection tests alone do not prove multi-process safety.

Persisted run events provide replay after SSE transport rotation or browser reconnect. There is no Redis Pub/Sub delivery dependency. Events and node records are written together under the run lock.

## When to add Redis

Measure history query time, active observers, job admission time, and queue throughput first. History now avoids idle timers and large snapshot payloads, and database queries have supporting indexes.

Redis can later provide shared notifications, rate limits, and a dedicated queue. Cache small summaries with owner-scoped keys and explicit invalidation. Keep authoritative execution state in PostgreSQL. A queue needs persistence and a no-eviction memory policy; it should not share an evictable cache. Pub/Sub notifications require database resync or persisted stream replay after disconnect.

Switching from the current single-database enqueue to a broker introduces a dual-write problem. Add a transactional outbox and idempotent dispatcher before sending jobs to Redis; do not save the run and enqueue it as unrelated best-effort operations.
