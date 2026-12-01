# Deployment and operations

## Existing Vercel project

Continue using the existing GitHub integration. `vercel.json` selects the production migration/build script and defines one daily maintenance request. There is no separate worker deployment, Docker runtime, or Redis requirement.

The first deployment needs a verified database backup and migration baseline, Vercel Fluid compute with a 300-second function limit, provider credentials, a random `CRON_SECRET`, and a Clerk `user.deleted` webhook targeting `/api/webhooks/clerk`. Secrets already configured on the deployed project do not need replacing. See the README for steps. Dashboard access is useful for verifying configuration; CLI or API configuration also works.

`npm run db:backup` uses native `pg_dump` (PostgreSQL 17 or newer for the current database); `PG_DUMP_PATH` can select its executable. It writes private custom-format dumps under ignored `.backups/`. Keep backups outside Git and test restoration with native `pg_restore` into an isolated database before migration. The first status-type migration requires a coordinated cutover with the old application. Never mark the baseline applied without checking schema compatibility.

Production builds run `prisma migrate deploy` before `next build`. This does not reset data or automatically baseline an unmanaged database. Preview builds do not migrate databases and must use a separate test database. A failed build does not undo migrations; subsequent changes should use backwards-compatible additions.

## Execution guarantees and limits

Submission saves a run snapshot and schedules `after()` work inside the same Next.js invocation. Execution is limited to four minutes, with 300 seconds reserved at the route level. Reconnecting to the owner-authorized event endpoint can dispatch a pending run. Atomic PostgreSQL claims prevent two requests from executing it concurrently. Closing a browser does not intentionally cancel execution.

This is not a durable job platform: platform termination can interrupt work. Recovery on reconnect or daily maintenance marks expired active runs failed and fences further writes. It never automatically repeats provider calls whose billing outcome is unknown. The user reviews recorded results and explicitly starts a new run. Workflows exceeding four minutes need a smaller scope; support for longer jobs would be a separate future requirement.

The editor polls for persisted events using the last event ID. The progress endpoint also supports SSE for older clients. Node results and their events are committed together. Monitor timeouts, stale leases, pending run age, provider failures and spending, database connections, and maintenance errors.

## Media and account lifecycle

New uploads use authenticated Cloudinary delivery and owner-checked application URLs. Existing registered public media remains public at its old provider URL until maintenance converts it and provider caches expire; API access fails closed during conversion. Unregistered legacy URLs require re-upload. Legacy base64 history is not migrated automatically.

Saved drafts and run snapshots have explicit asset references. Unreferenced ready assets get a 30-day retention window. Upload intents cannot be forgotten until their two-hour signature window expires. Cleanup claims assets atomically, confirms provider deletion across upload namespaces, and only then removes the database row. Failures retain a durable deletion record with retry backoff.

Verified Clerk deletion events disable the account, erase workflows and run history, and schedule media deletion. A minimal opaque Clerk-ID tombstone prevents late requests from recreating the account. External deletion is asynchronous; it is not complete when the webhook returns.

Daily maintenance requires `Authorization: Bearer CRON_SECRET`; missing configuration fails closed. It processes at most 50 cleanup/conversion pairs per invocation within a time budget. It is not an immediate-erasure guarantee, and a large backlog needs additional authenticated invocations. Monitor eligible asset counts and cleanup errors. Disable the old unsigned upload preset and enforce provider-side upload restrictions.

## Validation before rollout

Run lint, type checking, unit tests, a production build, and the PostgreSQL integration suite against a disposable `nextflow_test` database. CI starts PostgreSQL natively. Then verify authenticated text generation, private upload/download, image crop, video extraction, cancellation, reconnect, and two-tab save conflicts on a preview deployment. Provider credentials and actual deployed settings cannot be verified by unit tests.

## Redis

Redis is not needed for this usage. PostgreSQL holds run snapshots, events, asset references, and shared rate limits. Measure query latency and concurrent event observers before adding a cache or notification service. Owner-scoped cache keys need invalidation. If long-running jobs eventually require a broker, introduce a transactional outbox; do not independently save a run and publish a message.
