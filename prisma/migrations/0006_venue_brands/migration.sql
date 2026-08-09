DO $$ BEGIN
  CREATE TYPE "VenueBrandStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "VenueBrand" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "websiteUrl" TEXT,
  "status" "VenueBrandStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VenueBrand_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Venue"
  ADD COLUMN IF NOT EXISTS "brandId" TEXT,
  ADD COLUMN IF NOT EXISTS "branchName" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "VenueBrand_slug_key"
  ON "VenueBrand"("slug");
CREATE INDEX IF NOT EXISTS "VenueBrand_status_name_idx"
  ON "VenueBrand"("status", "name");
CREATE INDEX IF NOT EXISTS "Venue_brandId_status_idx"
  ON "Venue"("brandId", "status");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Venue_brandId_fkey'
  ) THEN
    ALTER TABLE "Venue"
      ADD CONSTRAINT "Venue_brandId_fkey"
      FOREIGN KEY ("brandId")
      REFERENCES "VenueBrand"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE;
  END IF;
END $$;
