-- Extend AgendaSource for qualified web collection without replacing the existing source model.
ALTER TYPE "AgendaSourceType" ADD VALUE 'OFFICIAL_WEBSITE';
ALTER TYPE "AgendaSourceType" ADD VALUE 'TICKETING';
ALTER TYPE "AgendaSourceType" ADD VALUE 'SEARCH_DISCOVERY';

CREATE TYPE "DiscoveryPublicationMode" AS ENUM ('ALL_AS_DRAFT', 'AUTO_PUBLISH_FULLY_VERIFIED');
CREATE TYPE "AiVerificationMode" AS ENUM ('OFF', 'MANUAL', 'VERIFY_NON_FULLY_VERIFIED', 'REQUIRED_FOR_AUTO_PUBLISH');
CREATE TYPE "SourceTrustLevel" AS ENUM ('OFFICIAL_VENUE', 'OFFICIAL_ORGANIZER', 'AUTHORIZED_TICKETING', 'KNOWN_TICKETING', 'SOCIAL_OFFICIAL', 'AGGREGATOR', 'SEARCH_RESULT');
CREATE TYPE "CrawlFrequency" AS ENUM ('MANUAL', 'DAILY', 'WEEKLY', 'MONTHLY');
CREATE TYPE "CrawlRunStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED');
CREATE TYPE "DiscoveredUrlStatus" AS ENUM ('DISCOVERED', 'FETCHED', 'SKIPPED', 'BLOCKED', 'FAILED');
CREATE TYPE "EventCandidateStatus" AS ENUM ('DISCOVERED', 'FETCHED', 'EXTRACTED', 'SECOND_CHECK_PENDING', 'VERIFIED', 'INCOMPLETE', 'CONFLICTED', 'READY_FOR_REVIEW', 'DRAFT_CREATED', 'AUTO_PUBLISHED', 'DUPLICATE', 'REJECTED', 'STALE', 'ERROR');
CREATE TYPE "ExtractedFieldStatus" AS ENUM ('CONFIRMED', 'INFERRED', 'AMBIGUOUS', 'CONFLICTED', 'NOT_FOUND');
CREATE TYPE "SecondCheckStatus" AS ENUM ('NOT_STARTED', 'PENDING', 'MATCHED', 'DIVERGED', 'UNAVAILABLE');
CREATE TYPE "VerificationRunStatus" AS ENUM ('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'CONFLICTED', 'UNAVAILABLE');
CREATE TYPE "VerificationProvider" AS ENUM ('ANTHROPIC', 'MOCK');
CREATE TYPE "MediaCandidateType" AS ENUM ('EVENT_COVER', 'VENUE_LOGO');
CREATE TYPE "MediaCandidateStatus" AS ENUM ('DISCOVERED', 'VALIDATED', 'NEEDS_REVIEW', 'APPROVED', 'REJECTED', 'UNAVAILABLE');
CREATE TYPE "MediaRightsStatus" AS ENUM ('RIGHTS_UNVERIFIED', 'APPROVED', 'REJECTED');

ALTER TABLE "AgendaSource"
  ADD COLUMN "trustLevel" "SourceTrustLevel" NOT NULL DEFAULT 'SEARCH_RESULT',
  ADD COLUMN "allowAutoPublish" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "requiresBrowser" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "crawlFrequency" "CrawlFrequency" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "lastSuccessfulRunAt" TIMESTAMP(3),
  ADD COLUMN "lastFailedRunAt" TIMESTAMP(3),
  ADD COLUMN "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lastContentHash" TEXT,
  ADD COLUMN "notes" TEXT;

CREATE TABLE "DiscoverySettings" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "publicationMode" "DiscoveryPublicationMode" NOT NULL DEFAULT 'ALL_AS_DRAFT',
  "aiVerificationMode" "AiVerificationMode" NOT NULL DEFAULT 'MANUAL',
  "minimumSecondCheckDelayMs" INTEGER NOT NULL DEFAULT 60000,
  "pastWindowDays" INTEGER NOT NULL DEFAULT 1,
  "futureWindowDays" INTEGER NOT NULL DEFAULT 180,
  "maxPagesPerRun" INTEGER NOT NULL DEFAULT 20,
  "maxPagesPerDomain" INTEGER NOT NULL DEFAULT 5,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DiscoverySettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VenueSourceProfile" (
  "id" TEXT NOT NULL,
  "venueId" TEXT NOT NULL,
  "officialDomain" TEXT,
  "homePageUrl" TEXT,
  "agendaPageUrl" TEXT,
  "ticketPageUrls" JSONB,
  "aliases" JSONB,
  "preferredStrategy" TEXT,
  "allowedDomains" JSONB,
  "searchTerms" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VenueSourceProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CrawlRun" (
  "id" TEXT NOT NULL,
  "venueId" TEXT,
  "agendaSourceId" TEXT,
  "triggeredById" TEXT,
  "status" "CrawlRunStatus" NOT NULL DEFAULT 'PENDING',
  "dryRun" BOOLEAN NOT NULL DEFAULT true,
  "searchEnabled" BOOLEAN NOT NULL DEFAULT false,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "pagesAttempted" INTEGER NOT NULL DEFAULT 0,
  "pagesFetched" INTEGER NOT NULL DEFAULT 0,
  "candidatesFound" INTEGER NOT NULL DEFAULT 0,
  "draftsCreated" INTEGER NOT NULL DEFAULT 0,
  "autoPublished" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" TEXT,
  "summary" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CrawlRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DiscoveredUrl" (
  "id" TEXT NOT NULL,
  "crawlRunId" TEXT NOT NULL,
  "venueId" TEXT,
  "agendaSourceId" TEXT,
  "url" TEXT NOT NULL,
  "canonicalUrl" TEXT NOT NULL,
  "discoveryMethod" TEXT NOT NULL,
  "title" TEXT,
  "snippet" TEXT,
  "status" "DiscoveredUrlStatus" NOT NULL DEFAULT 'DISCOVERED',
  "httpStatus" INTEGER,
  "contentType" TEXT,
  "contentLength" INTEGER,
  "contentHash" TEXT,
  "etag" TEXT,
  "lastModified" TEXT,
  "fetchedAt" TIMESTAMP(3),
  "structuredData" JSONB,
  "metadata" JSONB,
  "evidenceSnippets" JSONB,
  "errorMessage" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DiscoveredUrl_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EventCandidate" (
  "id" TEXT NOT NULL,
  "crawlRunId" TEXT NOT NULL,
  "venueId" TEXT,
  "draftId" TEXT,
  "status" "EventCandidateStatus" NOT NULL DEFAULT 'DISCOVERED',
  "title" TEXT,
  "normalizedTitle" TEXT,
  "description" TEXT,
  "startAt" TIMESTAMP(3),
  "originalStartOffset" TEXT,
  "endAt" TIMESTAMP(3),
  "lastEntryAt" TIMESTAMP(3),
  "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  "isFree" BOOLEAN,
  "priceMin" DECIMAL(10,2),
  "priceMax" DECIMAL(10,2),
  "currency" TEXT,
  "ticketUrl" TEXT,
  "organizer" TEXT,
  "attractions" JSONB,
  "hasOpenBar" BOOLEAN,
  "openBarDescription" TEXT,
  "openBarStartAt" TIMESTAMP(3),
  "openBarEndAt" TIMESTAMP(3),
  "externalStatus" TEXT,
  "canonicalUrl" TEXT,
  "fingerprint" TEXT,
  "fuzzyFingerprint" TEXT,
  "overallConfidence" INTEGER NOT NULL DEFAULT 0,
  "fullyVerified" BOOLEAN NOT NULL DEFAULT false,
  "secondCheckStatus" "SecondCheckStatus" NOT NULL DEFAULT 'NOT_STARTED',
  "firstNormalizedHash" TEXT,
  "secondNormalizedHash" TEXT,
  "warnings" JSONB,
  "criticalWarnings" JSONB,
  "possibleDuplicateId" TEXT,
  "collectedAt" TIMESTAMP(3),
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventCandidate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EventCandidateSource" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "agendaSourceId" TEXT,
  "discoveredUrlId" TEXT,
  "sourceUrl" TEXT NOT NULL,
  "sourceRole" TEXT NOT NULL,
  "contentHash" TEXT,
  "confidence" INTEGER NOT NULL DEFAULT 0,
  "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventCandidateSource_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExtractedEventField" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "fieldName" TEXT NOT NULL,
  "value" JSONB,
  "status" "ExtractedFieldStatus" NOT NULL,
  "confidence" INTEGER NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL,
  "extractionMethod" TEXT NOT NULL,
  "evidence" TEXT,
  "collectionPass" INTEGER NOT NULL DEFAULT 1,
  "extractedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExtractedEventField_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VerificationRun" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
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
  "stopReason" TEXT,
  "result" JSONB,
  "errorMessage" TEXT,
  "requestId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VerificationRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MediaCandidate" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT,
  "venueId" TEXT,
  "agendaSourceId" TEXT,
  "type" "MediaCandidateType" NOT NULL,
  "url" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "mimeType" TEXT,
  "width" INTEGER,
  "height" INTEGER,
  "aspectRatio" DECIMAL(8,4),
  "contentHash" TEXT,
  "perceptualHash" TEXT,
  "confidence" INTEGER NOT NULL DEFAULT 0,
  "discoveryMethod" TEXT NOT NULL,
  "status" "MediaCandidateStatus" NOT NULL DEFAULT 'DISCOVERED',
  "rightsStatus" "MediaRightsStatus" NOT NULL DEFAULT 'RIGHTS_UNVERIFIED',
  "possibleFavicon" BOOLEAN NOT NULL DEFAULT false,
  "possiblePlaceholder" BOOLEAN NOT NULL DEFAULT false,
  "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MediaCandidate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VenueSourceProfile_venueId_key" ON "VenueSourceProfile"("venueId");
CREATE INDEX "CrawlRun_status_createdAt_idx" ON "CrawlRun"("status", "createdAt");
CREATE INDEX "CrawlRun_venueId_createdAt_idx" ON "CrawlRun"("venueId", "createdAt");
CREATE INDEX "CrawlRun_agendaSourceId_createdAt_idx" ON "CrawlRun"("agendaSourceId", "createdAt");
CREATE UNIQUE INDEX "DiscoveredUrl_crawlRunId_canonicalUrl_key" ON "DiscoveredUrl"("crawlRunId", "canonicalUrl");
CREATE INDEX "DiscoveredUrl_canonicalUrl_idx" ON "DiscoveredUrl"("canonicalUrl");
CREATE INDEX "DiscoveredUrl_venueId_status_idx" ON "DiscoveredUrl"("venueId", "status");
CREATE UNIQUE INDEX "EventCandidate_draftId_key" ON "EventCandidate"("draftId");
CREATE INDEX "EventCandidate_status_createdAt_idx" ON "EventCandidate"("status", "createdAt");
CREATE INDEX "EventCandidate_venueId_startAt_idx" ON "EventCandidate"("venueId", "startAt");
CREATE INDEX "EventCandidate_fingerprint_idx" ON "EventCandidate"("fingerprint");
CREATE INDEX "EventCandidate_fuzzyFingerprint_idx" ON "EventCandidate"("fuzzyFingerprint");
CREATE UNIQUE INDEX "EventCandidateSource_candidateId_sourceUrl_key" ON "EventCandidateSource"("candidateId", "sourceUrl");
CREATE INDEX "EventCandidateSource_agendaSourceId_idx" ON "EventCandidateSource"("agendaSourceId");
CREATE INDEX "ExtractedEventField_candidateId_fieldName_collectionPass_idx" ON "ExtractedEventField"("candidateId", "fieldName", "collectionPass");
CREATE INDEX "VerificationRun_candidateId_createdAt_idx" ON "VerificationRun"("candidateId", "createdAt");
CREATE INDEX "VerificationRun_inputHash_promptVersion_status_idx" ON "VerificationRun"("inputHash", "promptVersion", "status");
CREATE UNIQUE INDEX "MediaCandidate_type_url_sourceUrl_key" ON "MediaCandidate"("type", "url", "sourceUrl");
CREATE INDEX "MediaCandidate_candidateId_status_idx" ON "MediaCandidate"("candidateId", "status");
CREATE INDEX "MediaCandidate_venueId_type_status_idx" ON "MediaCandidate"("venueId", "type", "status");

ALTER TABLE "VenueSourceProfile" ADD CONSTRAINT "VenueSourceProfile_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CrawlRun" ADD CONSTRAINT "CrawlRun_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CrawlRun" ADD CONSTRAINT "CrawlRun_agendaSourceId_fkey" FOREIGN KEY ("agendaSourceId") REFERENCES "AgendaSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DiscoveredUrl" ADD CONSTRAINT "DiscoveredUrl_crawlRunId_fkey" FOREIGN KEY ("crawlRunId") REFERENCES "CrawlRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DiscoveredUrl" ADD CONSTRAINT "DiscoveredUrl_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DiscoveredUrl" ADD CONSTRAINT "DiscoveredUrl_agendaSourceId_fkey" FOREIGN KEY ("agendaSourceId") REFERENCES "AgendaSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventCandidate" ADD CONSTRAINT "EventCandidate_crawlRunId_fkey" FOREIGN KEY ("crawlRunId") REFERENCES "CrawlRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EventCandidate" ADD CONSTRAINT "EventCandidate_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventCandidate" ADD CONSTRAINT "EventCandidate_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "ImportedEventDraft"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EventCandidateSource" ADD CONSTRAINT "EventCandidateSource_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "EventCandidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EventCandidateSource" ADD CONSTRAINT "EventCandidateSource_agendaSourceId_fkey" FOREIGN KEY ("agendaSourceId") REFERENCES "AgendaSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventCandidateSource" ADD CONSTRAINT "EventCandidateSource_discoveredUrlId_fkey" FOREIGN KEY ("discoveredUrlId") REFERENCES "DiscoveredUrl"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ExtractedEventField" ADD CONSTRAINT "ExtractedEventField_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "EventCandidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VerificationRun" ADD CONSTRAINT "VerificationRun_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "EventCandidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MediaCandidate" ADD CONSTRAINT "MediaCandidate_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "EventCandidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MediaCandidate" ADD CONSTRAINT "MediaCandidate_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MediaCandidate" ADD CONSTRAINT "MediaCandidate_agendaSourceId_fkey" FOREIGN KEY ("agendaSourceId") REFERENCES "AgendaSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
