ALTER TABLE "Event"
  ADD COLUMN "lastEntryAt" TIMESTAMP(3),
  ADD COLUMN "hasOpenBar" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "openBarDescription" TEXT,
  ADD COLUMN "openBarStartAt" TIMESTAMP(3),
  ADD COLUMN "openBarEndAt" TIMESTAMP(3);

ALTER TABLE "ImportedEventDraft"
  ADD COLUMN "lastEntryAt" TIMESTAMP(3),
  ADD COLUMN "hasOpenBar" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "openBarDescription" TEXT,
  ADD COLUMN "openBarStartAt" TIMESTAMP(3),
  ADD COLUMN "openBarEndAt" TIMESTAMP(3);
