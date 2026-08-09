DO $$ BEGIN
  CREATE TYPE "CsvImportStatus" AS ENUM ('UPLOADED', 'VALIDATED', 'READY', 'IMPORTED', 'FAILED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE "CsvImportRowStatus" AS ENUM ('VALID', 'INVALID', 'POSSIBLE_DUPLICATE', 'IMPORTED', 'IGNORED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "CsvImport" (
  "id" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "agendaSourceId" TEXT,
  "originalFileName" TEXT NOT NULL,
  "originalContent" BYTEA NOT NULL,
  "fileHash" TEXT NOT NULL,
  "status" "CsvImportStatus" NOT NULL DEFAULT 'UPLOADED',
  "totalRows" INTEGER NOT NULL DEFAULT 0,
  "validRows" INTEGER NOT NULL DEFAULT 0,
  "invalidRows" INTEGER NOT NULL DEFAULT 0,
  "duplicateRows" INTEGER NOT NULL DEFAULT 0,
  "selectedRows" INTEGER NOT NULL DEFAULT 0,
  "draftsCreated" INTEGER NOT NULL DEFAULT 0,
  "generalErrors" JSONB,
  "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "validatedAt" TIMESTAMP(3),
  "confirmedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "fileExpiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CsvImport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CsvImportRow" (
  "id" TEXT NOT NULL,
  "csvImportId" TEXT NOT NULL,
  "rowNumber" INTEGER NOT NULL,
  "rawPayload" JSONB NOT NULL,
  "rawPayloadExpiresAt" TIMESTAMP(3) NOT NULL,
  "normalizedPayload" JSONB,
  "status" "CsvImportRowStatus" NOT NULL,
  "validationErrors" JSONB,
  "validationWarnings" JSONB,
  "deduplicationKey" TEXT,
  "duplicateEventId" TEXT,
  "duplicateDraftId" TEXT,
  "selected" BOOLEAN NOT NULL DEFAULT false,
  "importedDraftId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CsvImportRow_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CsvImport_agendaSourceId_key" ON "CsvImport"("agendaSourceId");
CREATE INDEX IF NOT EXISTS "CsvImport_uploadedById_createdAt_idx" ON "CsvImport"("uploadedById", "createdAt");
CREATE INDEX IF NOT EXISTS "CsvImport_status_createdAt_idx" ON "CsvImport"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "CsvImport_fileHash_idx" ON "CsvImport"("fileHash");
CREATE INDEX IF NOT EXISTS "CsvImport_fileExpiresAt_idx" ON "CsvImport"("fileExpiresAt");
CREATE UNIQUE INDEX IF NOT EXISTS "CsvImportRow_importedDraftId_key" ON "CsvImportRow"("importedDraftId");
CREATE UNIQUE INDEX IF NOT EXISTS "CsvImportRow_csvImportId_rowNumber_key" ON "CsvImportRow"("csvImportId", "rowNumber");
CREATE INDEX IF NOT EXISTS "CsvImportRow_csvImportId_status_selected_idx" ON "CsvImportRow"("csvImportId", "status", "selected");
CREATE INDEX IF NOT EXISTS "CsvImportRow_deduplicationKey_idx" ON "CsvImportRow"("deduplicationKey");
CREATE INDEX IF NOT EXISTS "CsvImportRow_rawPayloadExpiresAt_idx" ON "CsvImportRow"("rawPayloadExpiresAt");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CsvImport_uploadedById_fkey') THEN ALTER TABLE "CsvImport" ADD CONSTRAINT "CsvImport_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CsvImport_agendaSourceId_fkey') THEN ALTER TABLE "CsvImport" ADD CONSTRAINT "CsvImport_agendaSourceId_fkey" FOREIGN KEY ("agendaSourceId") REFERENCES "AgendaSource"("id") ON DELETE SET NULL ON UPDATE CASCADE; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CsvImportRow_csvImportId_fkey') THEN ALTER TABLE "CsvImportRow" ADD CONSTRAINT "CsvImportRow_csvImportId_fkey" FOREIGN KEY ("csvImportId") REFERENCES "CsvImport"("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CsvImportRow_duplicateEventId_fkey') THEN ALTER TABLE "CsvImportRow" ADD CONSTRAINT "CsvImportRow_duplicateEventId_fkey" FOREIGN KEY ("duplicateEventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CsvImportRow_duplicateDraftId_fkey') THEN ALTER TABLE "CsvImportRow" ADD CONSTRAINT "CsvImportRow_duplicateDraftId_fkey" FOREIGN KEY ("duplicateDraftId") REFERENCES "ImportedEventDraft"("id") ON DELETE SET NULL ON UPDATE CASCADE; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CsvImportRow_importedDraftId_fkey') THEN ALTER TABLE "CsvImportRow" ADD CONSTRAINT "CsvImportRow_importedDraftId_fkey" FOREIGN KEY ("importedDraftId") REFERENCES "ImportedEventDraft"("id") ON DELETE SET NULL ON UPDATE CASCADE; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CsvImport_nonnegative_counts') THEN ALTER TABLE "CsvImport" ADD CONSTRAINT "CsvImport_nonnegative_counts" CHECK ("totalRows" >= 0 AND "validRows" >= 0 AND "invalidRows" >= 0 AND "duplicateRows" >= 0 AND "selectedRows" >= 0 AND "draftsCreated" >= 0); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CsvImportRow_positive_number') THEN ALTER TABLE "CsvImportRow" ADD CONSTRAINT "CsvImportRow_positive_number" CHECK ("rowNumber" >= 2); END IF;
END $$;
