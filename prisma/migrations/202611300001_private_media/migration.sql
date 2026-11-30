BEGIN;
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "cleanupAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "cleanupAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "cleanupError" TEXT,
ADD COLUMN     "cleanupLeaseAt" TIMESTAMP(3),
ADD COLUMN     "cleanupOwner" TEXT,
ADD COLUMN     "deliveryType" TEXT NOT NULL DEFAULT 'authenticated',
ADD COLUMN     "format" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "legacyUrl" TEXT,
ADD COLUMN     "retainUntil" TIMESTAMP(3),
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'pending',
ADD COLUMN     "uploadExpiresAt" TIMESTAMP(3),
ALTER COLUMN "bytes" SET DEFAULT 0;

-- Keep aliases for historical JSON graphs while all new API responses use private URLs.
UPDATE "Asset" SET "legacyUrl" = "url", "url" = '/api/assets/' || "id",
  "deliveryType" = 'upload', "status" = 'ready',
  "retainUntil" = CURRENT_TIMESTAMP + INTERVAL '30 days',
  "uploadExpiresAt" = "createdAt" + INTERVAL '2 hours';
ALTER TABLE "Asset" ALTER COLUMN "retainUntil" SET NOT NULL, ALTER COLUMN "uploadExpiresAt" SET NOT NULL;

-- CreateTable
CREATE TABLE "AssetReference" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "workflowId" TEXT,
    "runId" TEXT,

    CONSTRAINT "AssetReference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssetReference_workflowId_idx" ON "AssetReference"("workflowId");

-- CreateIndex
CREATE INDEX "AssetReference_runId_idx" ON "AssetReference"("runId");

-- CreateIndex
CREATE UNIQUE INDEX "AssetReference_assetId_workflowId_key" ON "AssetReference"("assetId", "workflowId");

-- CreateIndex
CREATE UNIQUE INDEX "AssetReference_assetId_runId_key" ON "AssetReference"("assetId", "runId");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_legacyUrl_key" ON "Asset"("legacyUrl");

-- CreateIndex
CREATE INDEX "Asset_status_cleanupAfter_idx" ON "Asset"("status", "cleanupAfter");

-- AddForeignKey
ALTER TABLE "AssetReference" ADD CONSTRAINT "AssetReference_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetReference" ADD CONSTRAINT "AssetReference_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetReference" ADD CONSTRAINT "AssetReference_runId_fkey" FOREIGN KEY ("runId") REFERENCES "WorkflowRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "AssetReference" ADD CONSTRAINT "AssetReference_one_parent" CHECK (num_nonnulls("workflowId", "runId") = 1);
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_status_check" CHECK ("status" IN ('pending', 'ready', 'deleting', 'deleted'));
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_kind_check" CHECK ("kind" IN ('image', 'video'));
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_delivery_check" CHECK ("deliveryType" IN ('upload', 'authenticated'));

-- Conservative backfill includes historical inputs and outputs, preventing premature collection.
INSERT INTO "AssetReference" ("id", "assetId", "workflowId")
SELECT md5(a."id" || ':workflow:' || w."id"), a."id", w."id"
FROM "Asset" a JOIN "Workflow" w ON w."userId" = a."userId"
WHERE strpos(COALESCE(w."nodes"::text, ''), a."legacyUrl") > 0 OR strpos(COALESCE(w."thumbnail", ''), a."legacyUrl") > 0;
INSERT INTO "AssetReference" ("id", "assetId", "runId")
SELECT md5(a."id" || ':run:' || r."id"), a."id", r."id"
FROM "Asset" a JOIN "Workflow" w ON w."userId" = a."userId" JOIN "WorkflowRun" r ON r."workflowId" = w."id"
WHERE strpos(COALESCE(r."snapshotNodes"::text, ''), a."legacyUrl") > 0
OR EXISTS (SELECT 1 FROM "NodeExecution" e WHERE e."runId" = r."id" AND
  (strpos(COALESCE(e."inputData"::text, ''), a."legacyUrl") > 0 OR strpos(COALESCE(e."outputData"::text, ''), a."legacyUrl") > 0));

COMMIT;
