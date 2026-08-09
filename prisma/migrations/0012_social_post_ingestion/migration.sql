-- CreateEnum
CREATE TYPE "SocialPostImportStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'EXTRACTED', 'PARTIAL', 'READY_FOR_REVIEW', 'DRAFTS_CREATED', 'FAILED', 'DISCARDED');

-- CreateEnum
CREATE TYPE "SocialSlideType" AS ENUM ('WEEKLY_SCHEDULE', 'EVENT_DETAIL', 'GENERAL_INFORMATION', 'VENUE_PROMOTION', 'MIXED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "VenueCandidateStatus" AS ENUM ('DISCOVERED', 'POSSIBLE_MATCH', 'READY_FOR_REVIEW', 'APPROVED', 'REJECTED', 'DUPLICATE');

-- AlterEnum
ALTER TYPE "AgendaSourceType" ADD VALUE 'SOCIAL_OFFICIAL_MANUAL_IMPORT';

-- AlterTable
ALTER TABLE "EventCandidate" ADD COLUMN     "venueCandidateId" TEXT;

-- AlterTable
ALTER TABLE "MediaCandidate" ADD COLUMN     "socialPostSlideId" TEXT;

-- CreateTable
CREATE TABLE "SocialPostImport" (
    "id" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "agendaSourceId" TEXT NOT NULL,
    "crawlRunId" TEXT NOT NULL,
    "venueId" TEXT,
    "postUrl" TEXT NOT NULL,
    "profileHandle" TEXT NOT NULL,
    "caption" TEXT,
    "publishedAt" TIMESTAMP(3),
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "status" "SocialPostImportStatus" NOT NULL DEFAULT 'UPLOADED',
    "inputHash" TEXT NOT NULL,
    "promptVersion" TEXT,
    "warningMessage" TEXT,
    "errorMessage" TEXT,
    "analysisSummary" JSONB,
    "draftsCreated" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "processedAt" TIMESTAMP(3),
    "discardedAt" TIMESTAMP(3),

    CONSTRAINT "SocialPostImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialPostSlide" (
    "id" TEXT NOT NULL,
    "socialPostImportId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "originalStoragePath" TEXT NOT NULL,
    "analysisStoragePath" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "type" "SocialSlideType" NOT NULL DEFAULT 'UNKNOWN',
    "classificationConfidence" INTEGER NOT NULL DEFAULT 0,
    "rawText" TEXT,
    "normalizedText" TEXT,
    "possibleDates" JSONB,
    "possibleTitles" JSONB,
    "evidenceRegions" JSONB,
    "warnings" JSONB,
    "errors" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialPostSlide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialPostEvent" (
    "id" TEXT NOT NULL,
    "socialPostImportId" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "temporaryId" TEXT NOT NULL,
    "extractionPayload" JSONB NOT NULL,
    "reconciledPayload" JSONB,
    "rejectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialPostEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VenueCandidate" (
    "id" TEXT NOT NULL,
    "socialPostImportId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "address" TEXT,
    "socialProfile" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "evidence" JSONB,
    "confidence" INTEGER NOT NULL DEFAULT 0,
    "possibleMatchVenueId" TEXT,
    "status" "VenueCandidateStatus" NOT NULL DEFAULT 'DISCOVERED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VenueCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialExtractionRun" (
    "id" TEXT NOT NULL,
    "socialPostImportId" TEXT NOT NULL,
    "provider" "VerificationProvider" NOT NULL,
    "model" TEXT NOT NULL,
    "effort" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "promptHash" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "status" "VerificationRunStatus" NOT NULL DEFAULT 'PENDING',
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "cacheReadTokens" INTEGER,
    "cacheCreationTokens" INTEGER,
    "estimatedCostUsd" DECIMAL(12,6),
    "stopReason" TEXT,
    "result" JSONB,
    "errorMessage" TEXT,
    "requestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialExtractionRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SocialPostImport_crawlRunId_key" ON "SocialPostImport"("crawlRunId");

-- CreateIndex
CREATE INDEX "SocialPostImport_status_createdAt_idx" ON "SocialPostImport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SocialPostImport_profileHandle_publishedAt_idx" ON "SocialPostImport"("profileHandle", "publishedAt");

-- CreateIndex
CREATE INDEX "SocialPostImport_venueId_createdAt_idx" ON "SocialPostImport"("venueId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SocialPostImport_postUrl_inputHash_key" ON "SocialPostImport"("postUrl", "inputHash");

-- CreateIndex
CREATE INDEX "SocialPostSlide_contentHash_idx" ON "SocialPostSlide"("contentHash");

-- CreateIndex
CREATE UNIQUE INDEX "SocialPostSlide_socialPostImportId_position_key" ON "SocialPostSlide"("socialPostImportId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "SocialPostSlide_socialPostImportId_contentHash_key" ON "SocialPostSlide"("socialPostImportId", "contentHash");

-- CreateIndex
CREATE INDEX "SocialPostEvent_candidateId_idx" ON "SocialPostEvent"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialPostEvent_socialPostImportId_temporaryId_key" ON "SocialPostEvent"("socialPostImportId", "temporaryId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialPostEvent_socialPostImportId_candidateId_key" ON "SocialPostEvent"("socialPostImportId", "candidateId");

-- CreateIndex
CREATE INDEX "VenueCandidate_normalizedName_status_idx" ON "VenueCandidate"("normalizedName", "status");

-- CreateIndex
CREATE INDEX "VenueCandidate_possibleMatchVenueId_idx" ON "VenueCandidate"("possibleMatchVenueId");

-- CreateIndex
CREATE UNIQUE INDEX "VenueCandidate_socialPostImportId_normalizedName_key" ON "VenueCandidate"("socialPostImportId", "normalizedName");

-- CreateIndex
CREATE INDEX "SocialExtractionRun_socialPostImportId_createdAt_idx" ON "SocialExtractionRun"("socialPostImportId", "createdAt");

-- CreateIndex
CREATE INDEX "SocialExtractionRun_inputHash_promptVersion_status_idx" ON "SocialExtractionRun"("inputHash", "promptVersion", "status");

-- CreateIndex
CREATE INDEX "EventCandidate_venueCandidateId_idx" ON "EventCandidate"("venueCandidateId");

-- CreateIndex
CREATE INDEX "MediaCandidate_socialPostSlideId_idx" ON "MediaCandidate"("socialPostSlideId");

-- AddForeignKey
ALTER TABLE "EventCandidate" ADD CONSTRAINT "EventCandidate_venueCandidateId_fkey" FOREIGN KEY ("venueCandidateId") REFERENCES "VenueCandidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaCandidate" ADD CONSTRAINT "MediaCandidate_socialPostSlideId_fkey" FOREIGN KEY ("socialPostSlideId") REFERENCES "SocialPostSlide"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPostImport" ADD CONSTRAINT "SocialPostImport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPostImport" ADD CONSTRAINT "SocialPostImport_agendaSourceId_fkey" FOREIGN KEY ("agendaSourceId") REFERENCES "AgendaSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPostImport" ADD CONSTRAINT "SocialPostImport_crawlRunId_fkey" FOREIGN KEY ("crawlRunId") REFERENCES "CrawlRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPostImport" ADD CONSTRAINT "SocialPostImport_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPostSlide" ADD CONSTRAINT "SocialPostSlide_socialPostImportId_fkey" FOREIGN KEY ("socialPostImportId") REFERENCES "SocialPostImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPostEvent" ADD CONSTRAINT "SocialPostEvent_socialPostImportId_fkey" FOREIGN KEY ("socialPostImportId") REFERENCES "SocialPostImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPostEvent" ADD CONSTRAINT "SocialPostEvent_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "EventCandidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VenueCandidate" ADD CONSTRAINT "VenueCandidate_socialPostImportId_fkey" FOREIGN KEY ("socialPostImportId") REFERENCES "SocialPostImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VenueCandidate" ADD CONSTRAINT "VenueCandidate_possibleMatchVenueId_fkey" FOREIGN KEY ("possibleMatchVenueId") REFERENCES "Venue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialExtractionRun" ADD CONSTRAINT "SocialExtractionRun_socialPostImportId_fkey" FOREIGN KEY ("socialPostImportId") REFERENCES "SocialPostImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
