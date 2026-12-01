# Design boundaries

The web routes authenticate, validate, authorize, and persist requests. `lib/workflow/graph.ts` defines shared graph contracts. The engine depends on executor and record interfaces, so tests can exercise orchestration without a database or provider. `executors.ts` contains node-specific behavior; `jobs.ts` adapts it to Prisma and execution leases.

The browser keeps the draft graph separate from preview state. `lib/runClient.ts` polls for progress using persisted event IDs. `lib/drafts.ts` serializes overlapping saves so each write uses the acknowledged revision.

## Responsibility / class diagram

These are conceptual responsibilities implemented with functions and TypeScript interfaces; React components remain functional.

```mermaid
classDiagram
    class WorkflowRoutes {
        +authorizeOwner()
        +saveWithRevision()
        +submitRun()
        +scheduleRunAfterResponse()
    }
    class GraphContract {
        +validate()
        +planGraph()
    }
    class RunExecution {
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
    RunExecution --> WorkflowEngine
    RunExecution --> PrismaRepository
    WorkflowEngine --> GraphContract
    WorkflowEngine --> EngineDependencies
    EngineDependencies <|.. RunExecution
    RunExecution --> ExecutorRegistry
    ExecutorRegistry --> MediaStorage
```

## System architecture

Each run has an immutable PostgreSQL snapshot. Next.js `after()` starts bounded execution inside the same application after the submission response. Atomic claims fence duplicate dispatches from reconnecting browsers. This requires no separate worker service.

```mermaid
flowchart LR
    Browser["Browser: draft editor and history viewer"]
    API["Next.js routes: auth, validation, revisions"]
    Clerk["Clerk"]
    DB[("PostgreSQL: drafts, jobs, events, assets, limits")]
    Execution["Same Vercel app: after, claim, engine (4 min)"]
    Maintenance["Daily authenticated maintenance route"]
    Providers["Generation providers"]
    Media["Cloudinary"]
    Progress["Owner-authorized progress endpoint"]
    Browser -->|CRUD and submit| API
    API --> Clerk
    API -->|Save snapshot and check revision| DB
    API -->|Post-response dispatch| Execution
    Execution -->|Claim this run atomically| DB
    Maintenance -->|Recover expired runs and collect media| DB
    Maintenance --> Media
    Execution --> Providers
    Execution --> Media
    Execution -->|Persist attempts and events| DB
    DB --> Progress
    Browser -->|Poll for events after last ID| Progress
    Progress -->|New events| Browser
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
    ASSET ||--o{ ASSET_REFERENCE : protects
    WORKFLOW |o--o{ ASSET_REFERENCE : references
    WORKFLOW_RUN |o--o{ ASSET_REFERENCE : references
    WORKFLOW ||--o{ WORKFLOW_RUN : snapshots
    WORKFLOW_RUN ||--o{ NODE_EXECUTION : records
    WORKFLOW_RUN ||--o{ RUN_EVENT : emits
    USER {
        string id PK
        string clerkId UK
        string email "nullable"
        datetime deletedAt "nullable tombstone"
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
        string status
        string deliveryType
        datetime retainUntil
    }
    ASSET_REFERENCE {
        string id PK
        string assetId FK
        string workflowId FK "nullable; exactly one parent"
        string runId FK "nullable; exactly one parent"
    }
    RATE_LIMIT {
        string key PK
        int count
        datetime expiresAt
    }
```

Rate-limit keys include the caller, action, and time window; they are intentionally independent of relational account deletion. Execution recovery deletes expired buckets. `AssetReference` records protect media used by saved drafts and immutable run snapshots. A check constraint requires exactly one workflow or run parent per reference. Account tombstones block late provisioning while external media deletion is retried until acknowledged.
