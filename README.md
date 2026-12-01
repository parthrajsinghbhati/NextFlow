# NextFlow

A visual AI workflow editor built with Next.js 16, React Flow, Zustand, Clerk, Prisma, and PostgreSQL. Connect text, images, and video to generation and media-processing nodes.

Runs execute inside the Next.js app using post-response work, with progress saved in PostgreSQL. The browser observes persisted events through reconnectable server-sent events (SSE); closing a tab does not cancel a job.

## Setup

Use Node.js **22.x (22.12 or later)**, npm, and PostgreSQL. Create Clerk, Cloudinary, and Groq accounts for the features you use. Text-only source-node workflows need neither Cloudinary nor a generation API key.

```sh
npm ci
cp .env.example .env
```

Fill in `.env`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection used by the app |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Authentication |
| `GROQ_API_KEY` | Text and vision generation |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Image generation using a Cloudflare Workers Free account |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Signed uploads, upload verification, and generated image storage |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Verify account-deletion webhooks |
| `CRON_SECRET` | Authenticate daily media cleanup; use a random secret of at least 32 characters |
| `FFMPEG_PATH` | Optional path to a managed FFmpeg binary; otherwise the bundled platform binary is used |

Only the Clerk publishable key belongs in a public environment variable. Cloudinary signing secrets and the Groq key stay on the server. Cloudinary must permit SHA-256 upload signatures and the image/video formats used by this app. Apply provider-side upload size restrictions and spending alerts: application checks cannot prevent every misuse of a still-valid upload signature. Disable the old unsigned upload preset if it is no longer used. Cloudinary upload signatures have the provider's validity window, not a custom one-use lifetime.

New uploads use authenticated Cloudinary delivery. The browser receives owner-checked `/api/assets/:id` URLs; provider download signatures stay on the server. Registered legacy public assets are converted by maintenance; their old URLs may remain accessible until conversion and provider cache invalidation complete. Unregistered legacy URLs must be uploaded again to establish ownership.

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

For a local production build:

```sh
npm run build
npm start
```

There is one application process. No separate worker, Docker, Redis, or worker hosting is required.

## GitHub → Vercel deployment

Keep the existing Vercel Git connection. Pushes to its configured production branch build and deploy the app. The repository's `vercel.json` selects `npm run build:vercel`, which applies pending Prisma migrations on **production builds only**, then builds Next.js. Preview databases must be separate from production and migrated separately.

An existing database created with `db push` needs the one-time baseline procedure above before its first migrated deployment. Do not bypass a failed migration or reset production data. Database changes happen before the build finishes: a failed build does not roll back a successful migration, so future migrations must remain compatible with the currently deployed app. Rehearse this first upgrade and coordinate its cutover because it changes historical status column types.

One-time configuration:

1. Use Node.js 22.x (22.12+) and enable Vercel Fluid compute, with 300-second functions supported. The run and reconnect routes declare that limit in code.
2. Keep existing provider/authentication secrets. Add `CRON_SECRET` for the daily cleanup route and `CLERK_WEBHOOK_SIGNING_SECRET` if not already configured.
3. In Clerk, subscribe `https://YOUR_APP/api/webhooks/clerk` to `user.deleted`.
4. Disable the retired unsigned Cloudinary preset and verify authenticated uploads are permitted.

The daily schedule is defined in `vercel.json`. It runs bounded media cleanup and converts registered public media. A large backlog takes multiple invocations; an operator can invoke the same endpoint with its bearer secret to drain it sooner. No dashboard action is required for ordinary code deployments after this setup.

The Google Font requires network access during builds. Media processing needs the bundled target-platform FFmpeg binary and temporary disk; validate image/video processing in a preview deployment before production rollout.

## Execution behavior

- Server validation rejects cycles, duplicate IDs, missing endpoints, incompatible ports, and multiple connections to scalar inputs. Image inputs support multiple parents.
- Full runs execute all nodes. A single/selected run also executes its ancestors, rebuilding inputs rather than reusing stale outputs.
- Independent nodes run with bounded concurrency. Failed parents block dependent nodes; independent branches can finish.
- Graph snapshots are immutable per run. Drafts contain configuration and layout; results live in execution records and asset storage.
- Jobs use atomic PostgreSQL claims, execution leases, and fenced writes. A stale invocation cannot keep recording results after losing its lease.
- A run has a four-minute execution deadline, leaving room inside a 300-second Vercel function. Provider and media operations have shorter deadlines. Larger workflows may time out and need a smaller execution scope.
- Run snapshots survive an interrupted invocation. Reconnecting dispatches a still-pending run. Interrupted active runs are marked failed after lease expiry on reconnect or daily maintenance; they are never automatically replayed because provider calls may already have been billed. Start a new run explicitly after reviewing results. This is bounded request execution, not a durable external queue with guaranteed automatic retries.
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

These are application defaults, not provider guarantees. Groq options use GPT OSS 20B/120B and Qwen 3.8 27B (vision preview), checked against [supported models](https://console.groq.com/docs/models) on 2026-11-30. Legacy Llama/Gemma model IDs are mapped to current replacements when validating a graph; review the selected model and its pricing before running migrated workflows. Provider availability and image-service access can change; configure and verify providers before relying on them. Image generation uses [Cloudflare Workers AI Flux Schnell](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/) on a **Workers Free account**. Its [free daily allowance](https://developers.cloudflare.com/workers-ai/platform/pricing/) is 10,000 neurons shared across the account; Free-plan requests stop when the allowance is exhausted. Keep that account on Workers Free: paid plans can charge beyond the allowance. Configure server-only `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` using Workers AI → Use REST API, plus Cloudinary storage. No Worker deployment or move from Vercel is needed. Pollinations is no longer called, even if its old key remains configured; legacy `pollinations-flux` selections normalize to `cloudflare-flux-schnell`. The provider uses four diffusion steps and a maximum 2,048-character prompt. The returned image is cropped/resized to the chosen output size. Requests are not retried automatically, and no paid-provider fallback is used.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

The local suite tests graph planning, failed-parent behavior, auth/ownership contracts, saving and preview behavior, stream reconnection/cancellation, bounded downloads, real image/video processing, and migrations in PGlite. It does not use your configured database or contact generation providers.

The separate integration suite uses real Prisma connections and PostgreSQL row locking. It refuses to run unless `NEXTFLOW_TEST_DATABASE_URL` explicitly names a disposable `nextflow_test` database:

```sh
# First migrate that disposable database, using its URL as DATABASE_URL.
NEXTFLOW_TEST_DATABASE_URL="postgresql://user:password@localhost:5432/nextflow_test" npm run test:integration
```

GitHub Actions provisions PostgreSQL, runs migrations and the integration suite, and checks the application build. Real authenticated browser flows and provider credentials still need a staging smoke test; they are not simulated by the unit suite.

## Architecture and operations

See the [system architecture, UML class, crow’s-foot ER, and workflow save diagrams](docs/architecture.md). Operational details are in the [deployment and operations guide](docs/operations.md). Redis is not required: PostgreSQL stores jobs and limits atomically. Add a broker or cache when measurements justify it, while retaining PostgreSQL as the authoritative record.
