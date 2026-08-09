-- CreateEnum
CREATE TYPE "PreferenceOnboardingStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'SKIPPED');

-- CreateTable
CREATE TABLE "UserPreferenceProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "onboardingStatus" "PreferenceOnboardingStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "priceLevels" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
    "completedAt" TIMESTAMP(3),
    "skippedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserPreferenceProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserPreferredCategory" (
    "profileId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    CONSTRAINT "UserPreferredCategory_pkey" PRIMARY KEY ("profileId","categoryId")
);

CREATE TABLE "UserPreferredTag" (
    "profileId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    CONSTRAINT "UserPreferredTag_pkey" PRIMARY KEY ("profileId","tagId")
);

CREATE TABLE "UserPreferredNeighborhood" (
    "profileId" TEXT NOT NULL,
    "neighborhoodId" TEXT NOT NULL,
    CONSTRAINT "UserPreferredNeighborhood_pkey" PRIMARY KEY ("profileId","neighborhoodId")
);

CREATE TABLE "FavoriteVenue" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FavoriteVenue_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserPreferenceProfile_userId_key" ON "UserPreferenceProfile"("userId");
CREATE INDEX "UserPreferredCategory_categoryId_idx" ON "UserPreferredCategory"("categoryId");
CREATE INDEX "UserPreferredTag_tagId_idx" ON "UserPreferredTag"("tagId");
CREATE INDEX "UserPreferredNeighborhood_neighborhoodId_idx" ON "UserPreferredNeighborhood"("neighborhoodId");
CREATE UNIQUE INDEX "FavoriteVenue_userId_venueId_key" ON "FavoriteVenue"("userId", "venueId");
CREATE INDEX "FavoriteVenue_venueId_idx" ON "FavoriteVenue"("venueId");

ALTER TABLE "UserPreferenceProfile" ADD CONSTRAINT "UserPreferenceProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserPreferredCategory" ADD CONSTRAINT "UserPreferredCategory_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "UserPreferenceProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserPreferredCategory" ADD CONSTRAINT "UserPreferredCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserPreferredTag" ADD CONSTRAINT "UserPreferredTag_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "UserPreferenceProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserPreferredTag" ADD CONSTRAINT "UserPreferredTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserPreferredNeighborhood" ADD CONSTRAINT "UserPreferredNeighborhood_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "UserPreferenceProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserPreferredNeighborhood" ADD CONSTRAINT "UserPreferredNeighborhood_neighborhoodId_fkey" FOREIGN KEY ("neighborhoodId") REFERENCES "Neighborhood"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FavoriteVenue" ADD CONSTRAINT "FavoriteVenue_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FavoriteVenue" ADD CONSTRAINT "FavoriteVenue_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;
