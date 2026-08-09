-- Extend the existing venue lifecycle without removing legacy states.
ALTER TYPE "VenueStatus" ADD VALUE IF NOT EXISTS 'INACTIVE';

-- Domain limits are enforced both by Zod and PostgreSQL.
ALTER TABLE "Venue"
  ADD CONSTRAINT "Venue_priceLevel_check"
  CHECK ("priceLevel" IS NULL OR "priceLevel" BETWEEN 1 AND 4);

ALTER TABLE "VenueTag"
  ADD CONSTRAINT "VenueTag_weight_check"
  CHECK ("weight" BETWEEN 1 AND 100);

ALTER TABLE "EventTag"
  ADD CONSTRAINT "EventTag_weight_check"
  CHECK ("weight" BETWEEN 1 AND 100);

ALTER TABLE "AgendaSource"
  ADD CONSTRAINT "AgendaSource_confidence_check"
  CHECK ("defaultConfidence" BETWEEN 0 AND 1);

ALTER TABLE "ImportedEventDraft"
  ADD CONSTRAINT "ImportedEventDraft_confidence_check"
  CHECK ("confidence" BETWEEN 0 AND 1);

ALTER TABLE "EventSource"
  ADD CONSTRAINT "EventSource_confidence_check"
  CHECK ("confidence" BETWEEN 0 AND 1);

ALTER TABLE "Event"
  ADD CONSTRAINT "Event_price_range_check"
  CHECK (
    ("priceMin" IS NULL OR "priceMin" >= 0)
    AND ("priceMax" IS NULL OR "priceMax" >= 0)
    AND ("priceMin" IS NULL OR "priceMax" IS NULL OR "priceMax" >= "priceMin")
    AND (NOT "isFree" OR (COALESCE("priceMin", 0) = 0 AND COALESCE("priceMax", 0) = 0))
  );

-- Prisma does not model partial unique indexes, so this invariant lives here.
CREATE UNIQUE INDEX "EventSource_one_primary_per_event"
  ON "EventSource"("eventId")
  WHERE "isPrimary" = true;
