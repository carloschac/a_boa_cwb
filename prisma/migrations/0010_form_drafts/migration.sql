-- CreateEnum
CREATE TYPE "FormDraftType" AS ENUM (
  'VENUE_CREATE',
  'VENUE_EDIT',
  'EVENT_CREATE',
  'EVENT_EDIT',
  'PARTNER_EVENT_CREATE',
  'PARTNER_EVENT_EDIT',
  'BRAND_CREATE',
  'BRAND_EDIT',
  'SOURCE_CREATE',
  'SOURCE_EDIT'
);

-- CreateEnum
CREATE TYPE "FormDraftStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'DISCARDED');

-- CreateTable
CREATE TABLE "FormDraft" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "formType" "FormDraftType" NOT NULL,
  "targetEntityId" TEXT,
  "payload" JSONB NOT NULL,
  "status" "FormDraftStatus" NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "discardedAt" TIMESTAMP(3),

  CONSTRAINT "FormDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FormDraft_userId_formType_status_updatedAt_idx"
ON "FormDraft"("userId", "formType", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "FormDraft_targetEntityId_status_idx"
ON "FormDraft"("targetEntityId", "status");

-- CreateIndex
CREATE INDEX "FormDraft_expiresAt_status_idx"
ON "FormDraft"("expiresAt", "status");

-- AddForeignKey
ALTER TABLE "FormDraft"
ADD CONSTRAINT "FormDraft_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
