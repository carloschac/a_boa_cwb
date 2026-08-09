ALTER TYPE "ImportedEventDraftStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

ALTER TABLE "VenueClaim" ADD COLUMN IF NOT EXISTS "relationshipType" TEXT NOT NULL DEFAULT 'OTHER';
ALTER TABLE "VenueClaim" ADD COLUMN IF NOT EXISTS "justification" TEXT NOT NULL DEFAULT 'Migração de registro existente';
ALTER TABLE "VenueClaim" ADD COLUMN IF NOT EXISTS "reviewNotes" TEXT;
ALTER TABLE "VenueClaim" ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3);
ALTER TABLE "VenueMembership" ADD COLUMN IF NOT EXISTS "originClaimId" TEXT;
ALTER TABLE "VenueMembership" ADD COLUMN IF NOT EXISTS "notes" TEXT;
ALTER TABLE "ImportedEventDraft" ADD COLUMN IF NOT EXISTS "partnerNotes" TEXT;
ALTER TABLE "ImportedEventDraft" ADD COLUMN IF NOT EXISTS "tagData" JSONB;
ALTER TABLE "ImportedEventDraft" ADD COLUMN IF NOT EXISTS "submittedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "DraftReviewHistory" (
  "id" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "actorUserId" TEXT,
  "action" TEXT NOT NULL,
  "fromStatus" "ImportedEventDraftStatus",
  "toStatus" "ImportedEventDraftStatus" NOT NULL,
  "reason" TEXT,
  "fields" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DraftReviewHistory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "VenueMembership_originClaimId_key" ON "VenueMembership"("originClaimId");
CREATE INDEX IF NOT EXISTS "DraftReviewHistory_draftId_createdAt_idx" ON "DraftReviewHistory"("draftId", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "VenueClaim_one_pending_per_user_venue" ON "VenueClaim"("claimantUserId", "venueId") WHERE "status" = 'PENDING';
CREATE UNIQUE INDEX IF NOT EXISTS "EventSource_one_primary_per_event" ON "EventSource"("eventId") WHERE "isPrimary" = true;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VenueMembership_originClaimId_fkey') THEN
    ALTER TABLE "VenueMembership" ADD CONSTRAINT "VenueMembership_originClaimId_fkey" FOREIGN KEY ("originClaimId") REFERENCES "VenueClaim"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DraftReviewHistory_draftId_fkey') THEN
    ALTER TABLE "DraftReviewHistory" ADD CONSTRAINT "DraftReviewHistory_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "ImportedEventDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DraftReviewHistory_actorUserId_fkey') THEN
    ALTER TABLE "DraftReviewHistory" ADD CONSTRAINT "DraftReviewHistory_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "VenueClaim" ALTER COLUMN "relationshipType" DROP DEFAULT;
ALTER TABLE "VenueClaim" ALTER COLUMN "justification" DROP DEFAULT;
