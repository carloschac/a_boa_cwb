CREATE TYPE "ExternalLinkType" AS ENUM ('OFFICIAL', 'TICKET', 'RESERVATION', 'WHATSAPP', 'MAP', 'OTHER');

ALTER TABLE "Venue" ADD COLUMN "externalUrl" TEXT;

CREATE TABLE "ExternalClick" (
  "id" TEXT NOT NULL,
  "eventId" TEXT,
  "venueId" TEXT,
  "userId" TEXT,
  "anonymousId" TEXT,
  "linkType" "ExternalLinkType" NOT NULL DEFAULT 'OFFICIAL',
  "destination" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExternalClick_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExternalClick_target_check" CHECK (
    (("eventId" IS NOT NULL)::int + ("venueId" IS NOT NULL)::int) = 1
  )
);

CREATE INDEX "ExternalClick_eventId_createdAt_idx" ON "ExternalClick"("eventId", "createdAt");
CREATE INDEX "ExternalClick_venueId_createdAt_idx" ON "ExternalClick"("venueId", "createdAt");
CREATE INDEX "ExternalClick_userId_createdAt_idx" ON "ExternalClick"("userId", "createdAt");

ALTER TABLE "ExternalClick" ADD CONSTRAINT "ExternalClick_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExternalClick" ADD CONSTRAINT "ExternalClick_venueId_fkey"
  FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExternalClick" ADD CONSTRAINT "ExternalClick_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
