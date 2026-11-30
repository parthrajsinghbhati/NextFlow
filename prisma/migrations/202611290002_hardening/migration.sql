-- Apply the upgrade atomically; do not leave a partially converted schema.
BEGIN;

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('pending', 'running', 'completed', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "ExecutionStatus" AS ENUM ('pending', 'running', 'completed', 'failed', 'blocked', 'cancelled');

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Workflow" ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "WorkflowRun" ADD COLUMN     "cancelRequested" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "deadlineAt" TIMESTAMP(3),
ADD COLUMN     "error" TEXT,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "leaseExpiresAt" TIMESTAMP(3),
ADD COLUMN     "leaseOwner" TEXT,
ADD COLUMN     "nodeIds" JSONB,
ADD COLUMN     "scope" TEXT NOT NULL DEFAULT 'full',
ADD COLUMN     "startedAt" TIMESTAMP(3);

ALTER TABLE "WorkflowRun" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "WorkflowRun" ALTER COLUMN "status" TYPE "RunStatus" USING (CASE WHEN "status" IN ('completed', 'failed', 'cancelled') THEN "status" ELSE 'failed' END)::"RunStatus";
ALTER TABLE "WorkflowRun" ALTER COLUMN "status" SET DEFAULT 'pending';

-- AlterTable
ALTER TABLE "NodeExecution" ADD COLUMN "attempt" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "NodeExecution" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "NodeExecution" ALTER COLUMN "status" TYPE "ExecutionStatus" USING (CASE WHEN "status" IN ('pending', 'running', 'completed', 'failed', 'blocked', 'cancelled') THEN "status" ELSE 'failed' END)::"ExecutionStatus";
ALTER TABLE "NodeExecution" ALTER COLUMN "status" SET DEFAULT 'pending';

-- Preserve historical duplicates as distinct attempts before adding uniqueness.
WITH numbered AS (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "runId", "nodeId" ORDER BY "startedAt", "id") AS attempt FROM "NodeExecution")
UPDATE "NodeExecution" AS execution SET "attempt" = numbered.attempt FROM numbered WHERE execution."id" = numbered."id";

-- CreateTable
CREATE TABLE "RunEvent" (
    "id" SERIAL NOT NULL,
    "runId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RunEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "RunEvent_runId_id_idx" ON "RunEvent"("runId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_publicId_key" ON "Asset"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_url_key" ON "Asset"("url");

-- CreateIndex
CREATE INDEX "Asset_userId_createdAt_idx" ON "Asset"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "RateLimit_expiresAt_idx" ON "RateLimit"("expiresAt");

-- CreateIndex
CREATE INDEX "Workflow_userId_updatedAt_id_idx" ON "Workflow"("userId", "updatedAt", "id");

-- CreateIndex
CREATE INDEX "WorkflowRun_workflowId_createdAt_id_idx" ON "WorkflowRun"("workflowId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "WorkflowRun_status_createdAt_idx" ON "WorkflowRun"("status", "createdAt");

-- CreateIndex
CREATE INDEX "WorkflowRun_status_leaseExpiresAt_idx" ON "WorkflowRun"("status", "leaseExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowRun_workflowId_idempotencyKey_key" ON "WorkflowRun"("workflowId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "NodeExecution_runId_startedAt_idx" ON "NodeExecution"("runId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "NodeExecution_runId_nodeId_attempt_key" ON "NodeExecution"("runId", "nodeId", "attempt");

-- AddForeignKey
ALTER TABLE "RunEvent" ADD CONSTRAINT "RunEvent_runId_fkey" FOREIGN KEY ("runId") REFERENCES "WorkflowRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


COMMIT;
