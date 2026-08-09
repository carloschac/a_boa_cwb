-- CreateEnum
CREATE TYPE "SocialMediaStorageProvider" AS ENUM ('LOCAL', 'CLOUDINARY');

-- CreateEnum
CREATE TYPE "SocialMediaAssetVariant" AS ENUM ('ORIGINAL', 'ANALYSIS');

-- Preserve the legacy local paths while allowing provider-backed assets.
ALTER TABLE "SocialPostSlide"
  ALTER COLUMN "originalStoragePath" DROP NOT NULL,
  ALTER COLUMN "analysisStoragePath" DROP NOT NULL;

-- CreateTable
CREATE TABLE "SocialMediaAsset" (
  "id" TEXT NOT NULL,
  "socialPostSlideId" TEXT NOT NULL,
  "variant" "SocialMediaAssetVariant" NOT NULL,
  "provider" "SocialMediaStorageProvider" NOT NULL,
  "storageKey" TEXT NOT NULL,
  "publicId" TEXT,
  "assetId" TEXT,
  "resourceType" TEXT,
  "deliveryType" TEXT,
  "format" TEXT,
  "mimeType" TEXT,
  "width" INTEGER,
  "height" INTEGER,
  "fileSize" INTEGER,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "SocialMediaAsset_pkey" PRIMARY KEY ("id")
);

-- Backfill every existing local slide without removing or rewriting legacy paths.
INSERT INTO "SocialMediaAsset" (
  "id", "socialPostSlideId", "variant", "provider", "storageKey",
  "resourceType", "deliveryType", "mimeType", "fileSize", "createdAt", "updatedAt"
)
SELECT
  'legacy_original_' || md5("id" || ':ORIGINAL'),
  "id", 'ORIGINAL', 'LOCAL', "originalStoragePath",
  'image', 'local', "mimeType", "fileSize", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "SocialPostSlide"
WHERE "originalStoragePath" IS NOT NULL;

INSERT INTO "SocialMediaAsset" (
  "id", "socialPostSlideId", "variant", "provider", "storageKey",
  "resourceType", "deliveryType", "format", "mimeType", "width", "height",
  "createdAt", "updatedAt"
)
SELECT
  'legacy_analysis_' || md5("id" || ':ANALYSIS'),
  "id", 'ANALYSIS', 'LOCAL', "analysisStoragePath",
  'image', 'local', 'jpg', 'image/jpeg', "width", "height",
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "SocialPostSlide"
WHERE "analysisStoragePath" IS NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "SocialMediaAsset_socialPostSlideId_variant_key"
  ON "SocialMediaAsset"("socialPostSlideId", "variant");

CREATE UNIQUE INDEX "SocialMediaAsset_provider_assetId_key"
  ON "SocialMediaAsset"("provider", "assetId");

CREATE INDEX "SocialMediaAsset_provider_publicId_idx"
  ON "SocialMediaAsset"("provider", "publicId");

CREATE INDEX "SocialMediaAsset_deletedAt_idx"
  ON "SocialMediaAsset"("deletedAt");

-- AddForeignKey
ALTER TABLE "SocialMediaAsset"
  ADD CONSTRAINT "SocialMediaAsset_socialPostSlideId_fkey"
  FOREIGN KEY ("socialPostSlideId") REFERENCES "SocialPostSlide"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
