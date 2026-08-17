-- CreateEnum
CREATE TYPE "WorkerJobType" AS ENUM ('DISCOVERY', 'RETENTION', 'ALL');

-- CreateEnum
CREATE TYPE "WorkerRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED', 'SKIPPED');

-- Allow retention to erase transient payloads without deleting editorial records.
ALTER TABLE "CsvImport" ALTER COLUMN "originalContent" DROP NOT NULL;
ALTER TABLE "CsvImport" ADD COLUMN "originalContentDeletedAt" TIMESTAMP(3);
ALTER TABLE "CsvImportRow" ALTER COLUMN "rawPayload" DROP NOT NULL;
ALTER TABLE "CsvImportRow" ADD COLUMN "rawPayloadDeletedAt" TIMESTAMP(3);
ALTER TABLE "ImportedEventDraft" ADD COLUMN "rawPayloadDeletedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "WorkerRun" (
  "id" TEXT NOT NULL,
  "jobType" "WorkerJobType" NOT NULL,
  "status" "WorkerRunStatus" NOT NULL DEFAULT 'RUNNING',
  "dryRun" BOOLEAN NOT NULL DEFAULT false,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  "sourcesEvaluated" INTEGER NOT NULL DEFAULT 0,
  "sourcesExecuted" INTEGER NOT NULL DEFAULT 0,
  "successes" INTEGER NOT NULL DEFAULT 0,
  "failures" INTEGER NOT NULL DEFAULT 0,
  "candidatesDiscovered" INTEGER NOT NULL DEFAULT 0,
  "durationMs" INTEGER,
  "errorMessage" TEXT,
  "summary" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkerRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkerRun_jobType_createdAt_idx" ON "WorkerRun"("jobType", "createdAt");
CREATE INDEX "WorkerRun_status_createdAt_idx" ON "WorkerRun"("status", "createdAt");
CREATE INDEX "CsvImportRow_rawPayloadExpiresAt_rawPayloadDeletedAt_idx" ON "CsvImportRow"("rawPayloadExpiresAt", "rawPayloadDeletedAt");
DROP INDEX "CsvImportRow_rawPayloadExpiresAt_idx";
CREATE INDEX "SocialMediaAsset_createdAt_deletedAt_idx" ON "SocialMediaAsset"("createdAt", "deletedAt");
