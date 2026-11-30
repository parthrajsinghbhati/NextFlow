# NextFlow

A visual AI workflow editor built with Next.js 16, React Flow, Zustand, Clerk, Prisma, and PostgreSQL. Connect text, images, and video to generation and media-processing nodes.

Runs are durable PostgreSQL jobs processed by a separate worker. The browser observes persisted events through reconnectable server-sent events (SSE); closing a tab does not cancel a job.

## Setup

Use Node.js **22.12 or later**, npm, and PostgreSQL. Create Clerk, Cloudinary, and Groq accounts for the features you use. Text-only source-node workflows need neither Cloudinary nor a generation API key.

```sh
npm ci
cp .env.example .env
```

Fill in `.env`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection used by the web app and worker |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Authentication |
| `GROQ_API_KEY` | Text and vision generation |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Signed uploads, upload verification, and generated image storage |
| `FFMPEG_PATH` | Optional path to a managed FFmpeg binary; otherwise the bundled platform binary is used |

Only the Clerk publishable key belongs in a public environment variable. Cloudinary signing secrets and the Groq key stay on the server. Cloudinary must permit SHA-256 upload signatures and the image/video formats used by this app. Apply provider-side upload size restrictions and spending alerts: application checks cannot prevent every misuse of a still-valid upload signature. Disable the old unsigned upload preset if it is no longer used. Cloudinary upload signatures have the provider's validity window, not a custom one-use lifetime.

Cloudinary delivery URLs currently use public `upload` delivery. Ownership checks protect application operations, but anyone given a media URL can fetch it. Use authenticated delivery before handling confidential media.

## Database migrations

For a **new, empty database**:

```sh
npm run db:migrate
```

For a database previously created with `prisma db push`, back it up and compare it with the baseline before deploying. If it matches `prisma/migrations/202611290001_baseline/migration.sql`, record that baseline as already applied, then apply the hardening migration:

```sh
npx prisma migrate resolve --applied 202611290001_baseline
npm run db:migrate
```

Do not run the baseline creation SQL over an existing schema. Resolve any drift first. Test the upgrade on a restored database copy before applying it to production.

The upgrade preserves completed/failed history and numbers historical duplicate executions as distinct attempts. Old unfinished runs become failed because their original request-bound execution cannot safely resume. Legacy media URLs must be uploaded again through the signed flow to establish ownership. Old base64 outputs are not migrated to Cloudinary automatically.

## Run the application

Start the web application:

```sh
npm run dev
```

In a second terminal, build and start the worker:

```sh
npm run build:worker
npm run worker
```

Both processes must use the same database and provider settings. `npm run worker` reads `.env` if present. Rebuild the worker after changing its TypeScript sources. Without a worker, submitted jobs stay pending.

For production, build both entry points and supervise them as separate processes:

```sh
npm run build
npm run build:worker
npm start
```

Run `npm run worker` separately. The web app may use request-based hosting; workers require a long-lived Node.js process with temporary disk space and FFmpeg support. Use a database pool sized for both services, UTC database sessions, restricted worker network access, and compatible binary packages for the target platform. The existing Google Font requires network access during the web build.

## Execution behavior

- Server validation rejects cycles, duplicate IDs, missing endpoints, incompatible ports, and multiple connections to scalar inputs. Image inputs support multiple parents.
- Full runs execute all nodes. A single/selected run also executes its ancestors, rebuilding inputs rather than reusing stale outputs.
- Independent nodes run with bounded concurrency. Failed parents block dependent nodes; independent branches can finish.
- Graph snapshots are immutable per run. Drafts contain configuration and layout; results live in execution records and asset storage.
- Jobs use atomic PostgreSQL claims, worker leases, and fenced writes. A stale worker cannot keep recording results after losing its lease.
- A run has a ten-minute execution deadline. Provider and media operations have their own shorter deadlines. Worker shutdown aborts its current run.
- Queued jobs survive worker restarts. Interrupted active jobs are marked failed after lease expiry, rather than automatically repeating possibly billed provider calls. Start a new run explicitly after reviewing results.
- Provider responses with `429` or `503` receive one bounded retry. Network failures with ambiguous outcomes are not automatically repeated. Exactly-once provider billing is not guaranteed.
- Use Cancel to request cancellation. Finished history remains available until explicitly deleted.
- Saving is debounced, acknowledged, and revision checked. A conflict returns `409`; export the draft before reloading. History preview is separate from the draft, and Restore is explicit and undoable.

## Current limits

| Limit | Value |
| --- | --- |
| Workflow request body | 512 KB |
| Graph | 100 nodes, 300 edges |
| Workflow name | 120 characters |
| Text configuration field | 32,000 characters |
| Image / video input | 10 MB / 50 MB |
| Images per vision call | 3 |
| Generation response | 2,048 tokens; bounded response bytes |
| Run submissions per user | 20 per hour |
| Active jobs per user / workflow | 2 / 1 |
| Run history per workflow | 500; delete finished runs to free space |
| Upload signing/registration requests | 30 per user per hour; a successful upload uses two requests |
| Workflow creation | 30 per user per hour; 1,000 workflows per user |
| Saves | 120 per user per minute |

These are application defaults, not provider guarantees. Groq options use GPT OSS 20B/120B and Qwen 3.8 27B (vision preview), checked against [supported models](https://console.groq.com/docs/models) on 2026-11-30. Legacy Llama/Gemma model IDs are mapped to current replacements when validating a graph; review the selected model and its pricing before running migrated workflows. Provider availability and image-service access can change; configure and verify providers before relying on them. The [Pollinations Classic endpoint](https://github.com/pollinations/pollinations/blob/master/APIDOCS.md) is best effort, chooses its image model, adds a logo, limits area to 768 × 768 pixels, and limits a shared IP to one image at least 45 seconds apart. Image generation surfaces provider limit failures; it does not bypass those limits. The internal legacy model key `pollinations-flux` remains for saved-graph compatibility.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build:worker
npm run build
```

The local suite tests graph planning, failed-parent behavior, auth/ownership contracts, saving and preview behavior, stream reconnection/cancellation, bounded downloads, real image/video processing, and migrations in PGlite. It does not use your configured database or contact generation providers.

The separate integration suite uses real Prisma connections and PostgreSQL row locking. It refuses to run unless `NEXTFLOW_TEST_DATABASE_URL` explicitly names a disposable `nextflow_test` database:

```sh
# First migrate that disposable database, using its URL as DATABASE_URL.
NEXTFLOW_TEST_DATABASE_URL="postgresql://user:password@localhost:5432/nextflow_test" npm run test:integration
```

GitHub Actions provisions PostgreSQL, runs migrations and the integration suite, and checks both builds. Real authenticated browser flows and provider credentials still need a staging smoke test; they are not simulated by the unit suite.

## Architecture and operations

See [architecture diagrams and design boundaries](docs/architecture.md) and [remaining operational work](docs/operations.md). Redis is not required: PostgreSQL stores jobs and limits atomically. Add a broker or cache when measurements justify it, while retaining PostgreSQL as the authoritative record.
