# Design boundaries

The web routes authenticate, validate, authorize, and persist requests. `lib/workflow/graph.ts` defines shared graph contracts. The engine depends on executor and record interfaces, so tests can exercise orchestration without a database or provider. `executors.ts` contains node-specific behavior; `jobs.ts` adapts it to Prisma and worker leases.

The browser keeps the draft graph separate from preview state. `lib/runClient.ts` observes events and reconnects using persisted event IDs. `lib/drafts.ts` serializes overlapping saves so each write uses the acknowledged revision.

## Responsibility / class diagram

These are conceptual responsibilities implemented with functions and TypeScript interfaces; React components remain functional.

```mermaid
classDiagram
    class WorkflowRoutes {
        +authorizeOwner()
        +saveWithRevision()
        +enqueueRun()
    }
    class GraphContract {
        +validate()
        +planGraph()
    }
    class WorkerJobs {
        +claimRun()
        +processRun()
        +recoverExpiredRuns()
    }
    class WorkflowEngine {
        +executeGraph()
        +executionScope()
    }
    class EngineDependencies {
        <<interface>>
        +execute()
        +record()
    }
    class ExecutorRegistry {
        +executeNode()
    }
    class MediaStorage {
        +assertOwnedMedia()
        +registerUpload()
        +storeImage()
    }
    class PrismaRepository
    WorkflowRoutes --> GraphContract
    WorkflowRoutes --> PrismaRepository
    WorkflowRoutes --> MediaStorage
    WorkerJobs --> WorkflowEngine
    WorkerJobs --> PrismaRepository
    WorkflowEngine --> GraphContract
    WorkflowEngine --> EngineDependencies
    EngineDependencies <|.. WorkerJobs
    WorkerJobs --> ExecutorRegistry
    ExecutorRegistry --> MediaStorage
```

## System architecture

The run row is both the immutable execution snapshot and the durable queue entry. This avoids a database/broker dual write. The worker is a separate process, not an HTTP task.

```mermaid
flowchart LR
    Browser["Browser: draft editor and history viewer"]
    API["Next.js routes: auth, validation, revisions"]
    Clerk["Clerk"]
    DB[("PostgreSQL: drafts, jobs, events, assets, limits")]
    Worker["Node worker: claim, lease, engine"]
    Providers["Generation providers"]
    Media["Cloudinary"]
    SSE["Owner-authorized SSE endpoint"]
    Browser -->|CRUD and submit| API
    API --> Clerk
    API -->|Atomic enqueue and revision checks| DB
    DB -->|Claim pending job| Worker
    Worker --> Providers
    Worker --> Media
    Worker -->|Persist attempts and events| DB
    DB --> SSE
    SSE -->|Replayable progress| Browser
    API -->|Signed upload parameters| Browser
    Browser -->|Direct signed upload| Media
    API -->|Verify resource ownership and size| Media
```

## Crow's-foot ER diagram

Graph definitions remain validated JSON. Every run stores its own immutable graph snapshot. `nodeId` is a logical reference to that snapshot, validated by the engine rather than a foreign key into a mutable draft.

```mermaid
erDiagram
    USER ||--o{ WORKFLOW : owns
    USER ||--o{ ASSET : owns
    WORKFLOW ||--o{ WORKFLOW_RUN : snapshots
    WORKFLOW_RUN ||--o{ NODE_EXECUTION : records
    WORKFLOW_RUN ||--o{ RUN_EVENT : emits
    USER {
        string id PK
        string clerkId UK
        string email "nullable"
    }
    WORKFLOW {
        string id PK
        string userId FK
        string name
        int revision
        json nodes
        json edges
    }
    WORKFLOW_RUN {
        string id PK
        string workflowId FK
        string idempotencyKey "unique per workflow when set"
        enum status
        json snapshotNodes
        json snapshotEdges
        json nodeIds
        string leaseOwner
        datetime leaseExpiresAt
        boolean cancelRequested
    }
    NODE_EXECUTION {
        string id PK
        string runId FK
        string nodeId
        int attempt "unique with runId and nodeId"
        enum status
        json inputData
        json outputData
    }
    RUN_EVENT {
        int id PK
        string runId FK
        string event
        json payload
    }
    ASSET {
        string id PK
        string userId FK
        string publicId UK
        string url UK
        string kind
        int bytes
    }
    RATE_LIMIT {
        string key PK
        int count
        datetime expiresAt
    }
```

Rate-limit keys include the caller, action, and time window; they are intentionally independent of relational account deletion. The worker deletes expired buckets. Assets are referenced by URL in graph/execution JSON, so foreign keys do not currently track those references. An explicit asset-reference table would support reliable retention and account-erasure workflows.
