# Design boundaries

The web routes authenticate, validate, authorize, and persist requests. `lib/workflow/graph.ts` defines shared graph contracts. The engine depends on executor and record interfaces, so tests can exercise orchestration without a database or provider. `executors.ts` contains node-specific behavior; `jobs.ts` adapts it to Prisma and execution leases.

The browser keeps the draft graph separate from preview state. `lib/runClient.ts` polls for progress using persisted event IDs. `lib/drafts.ts` serializes overlapping saves so each write uses the acknowledged revision.

## Responsibility / class diagram

The boxes represent module responsibilities. The workflow route coordinates the save, shared validators check the graph, and Prisma provides data access. The project implements these responsibilities with functions and TypeScript interfaces.

```mermaid
classDiagram
    class WorkflowRoutes {
        +authorizeOwner()
        +saveWithRevision()
        +submitRun()
        +scheduleRunAfterResponse()
    }
    class WorkflowUpdateValidator {
        +readJson()
        +parseUpdate()
    }
    class AssetReferences {
        +assertOwnedMedia()
        +syncAssetReferences()
    }
    class GraphContract {
        +parseGraph()
        +validateConnections()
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
    class PrismaDataAccess {
        +findOwnedWorkflow()
        +updateIfRevisionMatches()
        +transaction()
    }
    WorkflowRoutes --> WorkflowUpdateValidator
    WorkflowRoutes --> GraphContract
    WorkflowRoutes --> AssetReferences
    AssetReferences --> PrismaDataAccess
    WorkflowRoutes --> PrismaDataAccess
    WorkflowRoutes --> MediaStorage
    RunExecution --> WorkflowEngine
    RunExecution --> PrismaDataAccess
    WorkflowEngine --> GraphContract
    WorkflowEngine --> EngineDependencies
    RunExecution ..> EngineDependencies : supplies callbacks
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

Graph definitions remain validated JSON. Every run stores its own immutable graph snapshot. `nodeId` is a logical reference to that snapshot, validated by the engine rather than a foreign key into a mutable draft. Clerk manages authentication sessions, and provider API keys live in server environment variables. The application database stores the user’s Clerk ID and workflow data.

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

## Save workflow request sequence

This is the actual [workflow update route](../app/api/workflows/%5Bid%5D/route.ts). A save writes a draft and increments its revision. Starting a run is a separate request.

```mermaid
sequenceDiagram
    actor User
    participant Editor as Workflow editor
    participant API as Next.js workflow route
    participant Auth as Clerk
    participant Validator as Update and graph validators
    participant DB as Prisma and PostgreSQL

    User->>Editor: Edit and save
    Editor->>API: PUT /api/workflows/{id} with draft and revision
    API->>Auth: Resolve signed-in user
    Auth-->>API: User ID or no session
    break No signed-in user
        API-->>Editor: 401 Unauthorized
    end
    API->>Validator: Read JSON and validate update fields
    API->>DB: Check save rate limit and find workflow owned by user
    break Workflow missing or inaccessible
        API-->>Editor: 404 Workflow not found
    end
    opt Graph included
        API->>Validator: Validate nodes, edges, and connections
        API->>DB: Verify ownership of referenced media
    end
    Note over API,DB: Invalid input returns 400. A rate limit returns 429.
    API->>DB: Begin transaction and lock active user
    API->>DB: Update draft only when revision matches
    alt Revision matches
        opt Graph included
            API->>DB: Synchronize media references
        end
        DB-->>API: Commit and return new revision and updated time
        API-->>Editor: 200 Saved
        Editor->>Editor: Use new revision for next save
    else Revision no longer matches
        API->>DB: Roll back
        API-->>Editor: 409 Export draft and reload
    end
```

## Save workflow activity

```mermaid
flowchart TD
    Start([Save requested]) --> SignedIn{Signed in?}
    SignedIn -->|No| Unauthorized[Return 401]
    SignedIn -->|Yes| Body{Valid update body?}
    Body -->|No| Invalid[Return validation error]
    Body -->|Yes| Rate{Within save limit?}
    Rate -->|No| Limited[Return 429]
    Rate -->|Yes| Owner{Owns workflow?}
    Owner -->|No| Missing[Return 404]
    Owner -->|Yes| Graph{Graph included?}
    Graph -->|Yes| ValidGraph{Valid graph and owned media?}
    ValidGraph -->|No| Invalid
    Graph -->|No| Lock[Begin transaction and lock active user]
    ValidGraph -->|Yes| Lock
    Lock --> Active{Account still active?}
    Active -->|No| Forbidden[Roll back and return 403]
    Active -->|Yes| Revision{Revision matches?}
    Revision -->|No| Conflict[Roll back and return 409]
    Revision -->|Yes| Update[Update draft and increment revision]
    Update --> Sync[Sync media references if graph changed]
    Sync --> Commit[Commit transaction]
    Commit --> Saved([Return 200 and new revision])
```
