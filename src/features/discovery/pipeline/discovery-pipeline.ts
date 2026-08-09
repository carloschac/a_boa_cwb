import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { toAuditJson, writeAudit } from "@/features/audit/audit";
import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";
import { publishEditorialDraft } from "@/features/partner/editorial-publish-service";
import { calculateCandidateConfidence } from "../domain/confidence";
import { decideCandidateOutcome } from "../domain/decision";
import { createCandidateFingerprint, createFuzzyFingerprint, hashNormalizedCandidate, normalizeComparableTitle } from "../domain/normalization";
import type { CollectedPage, NormalizedEventCandidate } from "../domain/types";
import { validateCandidateDates } from "../domain/validation";
import { extractEventsFromPage } from "../extractors/event-extractor";
import { extractMediaCandidates } from "../extractors/media-extractor";
import { discoverCandidateLinks } from "../extractors/candidate-links";
import { fetchPublicPage } from "../fetch/page-fetcher";
import { fetchPublicPageWithBrowser } from "../fetch/browser-page-fetcher";
import { isAllowedByRobots } from "../fetch/robots";
import { DomainThrottle, withTransientHttpRetry } from "../fetch/domain-throttle";
import { validateRemoteImage, type ImageValidationResult } from "../media/image-validation";

export interface DiscoveryRunOptions {
  client: PrismaClient;
  venueSlugs?: string[];
  sourceIds?: string[];
  dryRun: boolean;
  persist: boolean;
  actorUserId?: string;
  now?: Date;
  secondCheckDelayMs?: number;
  maxPages?: number;
  pageFetcher?: (url: string) => Promise<CollectedPage>;
  browserPageFetcher?: (url: string) => Promise<CollectedPage>;
  robotsChecker?: (url: string) => Promise<boolean>;
  mediaValidator?: (url: string) => Promise<ImageValidationResult>;
}

export interface DiscoveryRunReport {
  runId: string | null;
  dryRun: boolean;
  sourcesConsidered: number;
  urlsAttempted: number;
  urlsFetched: number;
  candidates: number;
  fullyVerified: number;
  incomplete: number;
  conflicted: number;
  duplicates: number;
  draftsCreated: number;
  autoPublished: number;
  mediaCandidates: number;
  failures: Array<{ url: string; message: string }>;
  outcomes: Array<{ url: string; title: string | null; confidence: number; fullyVerified: boolean; outcome: string }>;
}

export async function runDiscoveryPipeline(options: DiscoveryRunOptions): Promise<DiscoveryRunReport> {
  if (options.dryRun && options.persist) throw new Error("Dry-run não pode persistir dados");
  const now = options.now ?? new Date();
  const pageFetcher = options.pageFetcher ?? fetchPublicPage;
  const browserPageFetcher = options.browserPageFetcher ?? fetchPublicPageWithBrowser;
  const robotsChecker = options.robotsChecker ?? isAllowedByRobots;
  const mediaValidator = options.mediaValidator ?? validateRemoteImage;
  const settings = await options.client.discoverySettings.findUnique({ where: { id: "global" } });
  const effectiveSettings = settings ?? {
    publicationMode: "ALL_AS_DRAFT" as const,
    aiVerificationMode: "MANUAL" as const,
    minimumSecondCheckDelayMs: 60_000,
    pastWindowDays: 1,
    futureWindowDays: 180,
    maxPagesPerRun: 20,
    maxPagesPerDomain: 5,
  };
  const throttle = new DomainThrottle(options.pageFetcher ? 0 : 750, effectiveSettings.maxPagesPerDomain);
  const sources = await options.client.agendaSource.findMany({
    where: {
      status: "ACTIVE",
      sourceUrl: { not: null },
      ...(options.sourceIds?.length ? { id: { in: options.sourceIds } } : {}),
      ...(options.venueSlugs?.length ? { venue: { slug: { in: options.venueSlugs } } } : {}),
    },
    include: { venue: { include: { brand: true, sourceProfile: true } } },
    orderBy: { updatedAt: "asc" },
    take: Math.min(options.maxPages ?? effectiveSettings.maxPagesPerRun, 100),
  });
  const report: DiscoveryRunReport = { runId: null, dryRun: options.dryRun, sourcesConsidered: sources.length, urlsAttempted: 0, urlsFetched: 0, candidates: 0, fullyVerified: 0, incomplete: 0, conflicted: 0, duplicates: 0, draftsCreated: 0, autoPublished: 0, mediaCandidates: 0, failures: [], outcomes: [] };
  const run = options.persist
    ? await options.client.crawlRun.create({ data: { status: "RUNNING", dryRun: false, searchEnabled: false, triggeredById: options.actorUserId ?? null, venueId: sources.length === 1 ? sources[0]?.venueId ?? null : null, agendaSourceId: sources.length === 1 ? sources[0]?.id ?? null : null, startedAt: now } })
    : null;
  report.runId = run?.id ?? null;
  for (const source of sources) {
    const url = source.sourceUrl!;
    report.urlsAttempted++;
    if (isSocialUrl(url)) {
      report.failures.push({ url, message: "Redes sociais não são coletadas automaticamente" });
      continue;
    }
    try {
      if (!(await robotsChecker(url))) throw new Error("Coleta bloqueada por robots.txt");
      await throttle.wait(url);
      let firstPage = await withTransientHttpRetry(() => pageFetcher(url));
      report.urlsFetched++;
      const extractionContext = {
        venueId: source.venueId,
        venueName: source.venue?.name ?? null,
        sourceType: source.type,
        sourceTrustLevel: source.trustLevel,
        ...(source.venue?.cityId ? { timezone: "America/Sao_Paulo" } : {}),
      };
      let firstCandidates = extractEventsFromPage(firstPage, extractionContext);
      if (!firstCandidates.length && source.requiresBrowser) {
        await throttle.wait(url);
        firstPage = await browserPageFetcher(url);
        firstCandidates = extractEventsFromPage(firstPage, extractionContext);
      }
      let collectedUrl = url;
      if (!firstCandidates.length) {
        const allowedDomains = jsonStringArray(source.venue?.sourceProfile?.allowedDomains ?? null);
        const links = discoverCandidateLinks(firstPage.body, firstPage.finalUrl, allowedDomains, Math.min(3, effectiveSettings.maxPagesPerDomain - 1));
        for (const link of links) {
          if (!(await robotsChecker(link))) continue;
          report.urlsAttempted++;
          await throttle.wait(link);
          const linkedPage = await withTransientHttpRetry(() => pageFetcher(link));
          report.urlsFetched++;
          const linkedCandidates = extractEventsFromPage(linkedPage, extractionContext);
          if (linkedCandidates.length) {
            firstPage = linkedPage;
            firstCandidates = linkedCandidates;
            collectedUrl = link;
            break;
          }
        }
      }
      const media = await Promise.all(extractMediaCandidates(firstPage.body, firstPage.canonicalUrl).slice(0, 5).map(async (item) => {
        try { return { ...item, validation: await mediaValidator(item.url) }; }
        catch (error) { return { ...item, validation: { valid: false, mimeType: null, width: null, height: null, contentHash: null, reason: error instanceof Error ? error.message : "Falha na validação" } }; }
      }));
      report.mediaCandidates += media.length;
      const discoveredUrl = options.persist && run
        ? await options.client.discoveredUrl.upsert({ where: { crawlRunId_canonicalUrl: { crawlRunId: run.id, canonicalUrl: firstPage.canonicalUrl } }, create: { crawlRunId: run.id, venueId: source.venueId, agendaSourceId: source.id, url: collectedUrl, canonicalUrl: firstPage.canonicalUrl, discoveryMethod: collectedUrl === url ? "DIRECT_SOURCE" : "OFFICIAL_LINK", status: "FETCHED", httpStatus: firstPage.status, contentType: firstPage.contentType, contentLength: firstPage.contentLength, contentHash: firstPage.contentHash, etag: firstPage.etag, lastModified: firstPage.lastModified, fetchedAt: new Date(firstPage.fetchedAt) }, update: { status: "FETCHED", httpStatus: firstPage.status, contentType: firstPage.contentType, contentLength: firstPage.contentLength, contentHash: firstPage.contentHash, etag: firstPage.etag, lastModified: firstPage.lastModified, fetchedAt: new Date(firstPage.fetchedAt) } })
        : null;
      if (!firstCandidates.length) {
        if (options.persist) await persistStandaloneMedia(options.client, source, media.filter((item) => item.type === "VENUE_LOGO"));
        await markSourceSuccess(options.client, source.id, firstPage.contentHash, options.persist);
        continue;
      }
      const delay = options.secondCheckDelayMs ?? effectiveSettings.minimumSecondCheckDelayMs;
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(delay, 60_000)));
      await throttle.wait(url);
      const secondPage = source.requiresBrowser ? await browserPageFetcher(collectedUrl) : await withTransientHttpRetry(() => pageFetcher(collectedUrl));
      const secondCandidates = extractEventsFromPage(secondPage, extractionContext);
      for (const [index, candidate] of firstCandidates.entries()) {
        report.candidates++;
        const second = secondCandidates[index] ?? null;
        const firstHash = hashNormalizedCandidate(candidateSnapshot(candidate));
        const secondHash = second ? hashNormalizedCandidate(candidateSnapshot(second)) : null;
        const secondMatched = firstHash === secondHash;
        const dateValidation = validateCandidateDates(candidate, { now, pastDays: effectiveSettings.pastWindowDays, futureDays: effectiveSettings.futureWindowDays });
        candidate.warnings.push(...dateValidation.warnings);
        candidate.criticalWarnings.push(...dateValidation.criticalWarnings);
        const duplicate = await findDuplicate(options.client, candidate);
        const confidence = calculateCandidateConfidence({ candidate, sourceTrustLevel: source.trustLevel, sourceAllowsAutoPublish: source.allowAutoPublish, secondCheckMatched: secondMatched, duplicateUnresolved: Boolean(duplicate), sourceReachable: true });
        const venuePublished = source.venue?.status === "PUBLISHED";
        const stale = Boolean(candidate.startAt && new Date(candidate.startAt) < new Date(now.getTime() - effectiveSettings.pastWindowDays * 86_400_000));
        const outcome = decideCandidateOutcome({ fullyVerified: confidence.fullyVerified, publicationMode: effectiveSettings.publicationMode, sourceAllowsAutoPublish: source.allowAutoPublish, venuePublished, secondCheckMatched: secondMatched, hasCriticalWarnings: candidate.criticalWarnings.length > 0 || !secondMatched, duplicate: Boolean(duplicate), stale });
        if (confidence.fullyVerified) report.fullyVerified++; else report.incomplete++;
        if (!secondMatched || candidate.criticalWarnings.length) report.conflicted++;
        if (duplicate) report.duplicates++;
        report.outcomes.push({ url: candidate.canonicalUrl, title: candidate.title, confidence: confidence.overallConfidence, fullyVerified: confidence.fullyVerified, outcome });
        if (options.persist && run && candidate.title) {
          const persisted = await persistCandidate(options.client, { runId: run.id, discoveredUrlId: discoveredUrl?.id ?? null, source, candidate, media, confidence, firstHash, secondHash, duplicate, outcome, ...(options.actorUserId ? { actorUserId: options.actorUserId } : {}) });
          if (persisted.draftCreated) report.draftsCreated++;
          if (persisted.autoPublished) report.autoPublished++;
        }
      }
      await markSourceSuccess(options.client, source.id, firstPage.contentHash, options.persist);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha desconhecida";
      report.failures.push({ url, message });
      if (options.persist) await options.client.agendaSource.update({ where: { id: source.id }, data: { lastFailedRunAt: new Date(), consecutiveFailures: { increment: 1 } } });
    }
  }
  if (run) {
    await options.client.crawlRun.update({ where: { id: run.id }, data: { status: report.failures.length ? (report.urlsFetched ? "PARTIAL" : "FAILED") : "COMPLETED", completedAt: new Date(), pagesAttempted: report.urlsAttempted, pagesFetched: report.urlsFetched, candidatesFound: report.candidates, draftsCreated: report.draftsCreated, autoPublished: report.autoPublished, summary: toAuditJson(report) } });
  }
  return report;
}

type SourceRecord = Prisma.AgendaSourceGetPayload<{
  include: { venue: { include: { brand: true; sourceProfile: true } } };
}>;

async function persistCandidate(client: PrismaClient, input: {
  runId: string;
  discoveredUrlId: string | null;
  source: SourceRecord;
  candidate: NormalizedEventCandidate;
  media: Array<ReturnType<typeof extractMediaCandidates>[number] & { validation: ImageValidationResult }>;
  confidence: ReturnType<typeof calculateCandidateConfidence>;
  firstHash: string;
  secondHash: string | null;
  duplicate: { id: string; kind: "EVENT" | "CANDIDATE" } | null;
  outcome: string;
  actorUserId?: string;
}) {
  return client.$transaction(async (tx) => {
    const fingerprint = input.candidate.venueId && input.candidate.title && input.candidate.startAt ? createCandidateFingerprint({ venueId: input.candidate.venueId, title: input.candidate.title, startAt: input.candidate.startAt, timezone: input.candidate.timezone }) : null;
    if (input.duplicate?.kind === "CANDIDATE") {
      const existingCandidate = await tx.eventCandidate.findUniqueOrThrow({ where: { id: input.duplicate.id } });
      await tx.eventCandidateSource.upsert({
        where: { candidateId_sourceUrl: { candidateId: existingCandidate.id, sourceUrl: input.candidate.canonicalUrl } },
        create: { candidateId: existingCandidate.id, agendaSourceId: input.source.id, discoveredUrlId: input.discoveredUrlId, sourceUrl: input.candidate.canonicalUrl, sourceRole: "CORROBORATING", contentHash: input.firstHash, confidence: input.confidence.overallConfidence },
        update: { agendaSourceId: input.source.id, discoveredUrlId: input.discoveredUrlId, contentHash: input.firstHash, confidence: input.confidence.overallConfidence, lastSeenAt: new Date() },
      });
      await tx.eventCandidate.update({ where: { id: existingCandidate.id }, data: { overallConfidence: Math.max(existingCandidate.overallConfidence, input.confidence.overallConfidence), warnings: toNullableJson([...jsonStringArray(existingCandidate.warnings), "Fonte adicional anexada ao candidato existente"]) } });
      return { candidateId: existingCandidate.id, draftId: existingCandidate.draftId, draftCreated: false, autoPublished: false };
    }
    const created = await tx.eventCandidate.create({
      data: {
        crawlRunId: input.runId,
        venueId: input.candidate.venueId,
        status: input.outcome === "DUPLICATE" ? "DUPLICATE" : input.confidence.fullyVerified ? "READY_FOR_REVIEW" : input.secondHash !== input.firstHash ? "CONFLICTED" : "INCOMPLETE",
        title: input.candidate.title,
        normalizedTitle: input.candidate.normalizedTitle,
        description: input.candidate.description,
        startAt: dateOrNull(input.candidate.startAt),
        originalStartOffset: input.candidate.originalStartOffset,
        endAt: dateOrNull(input.candidate.endAt),
        lastEntryAt: dateOrNull(input.candidate.lastEntryAt),
        timezone: input.candidate.timezone,
        isFree: input.candidate.isFree,
        priceMin: input.candidate.priceMin,
        priceMax: input.candidate.priceMax,
        currency: input.candidate.currency,
        ticketUrl: input.candidate.ticketUrl,
        organizer: input.candidate.organizer,
        attractions: toNullableJson(input.candidate.attractions),
        hasOpenBar: input.candidate.hasOpenBar,
        openBarDescription: input.candidate.openBarDescription,
        openBarStartAt: dateOrNull(input.candidate.openBarStartAt),
        openBarEndAt: dateOrNull(input.candidate.openBarEndAt),
        externalStatus: input.candidate.externalStatus,
        canonicalUrl: input.candidate.canonicalUrl,
        fingerprint,
        fuzzyFingerprint: input.candidate.title ? createFuzzyFingerprint(input.candidate.title) : null,
        overallConfidence: input.confidence.overallConfidence,
        fullyVerified: input.confidence.fullyVerified,
        secondCheckStatus: input.secondHash === input.firstHash ? "MATCHED" : "DIVERGED",
        firstNormalizedHash: input.firstHash,
        secondNormalizedHash: input.secondHash,
        warnings: toNullableJson([...input.candidate.warnings, ...input.confidence.blockers]),
        criticalWarnings: toNullableJson(input.candidate.criticalWarnings),
        possibleDuplicateId: input.duplicate?.id ?? null,
        collectedAt: new Date(),
        verifiedAt: input.confidence.fullyVerified ? new Date() : null,
      },
    });
    await tx.eventCandidateSource.create({ data: { candidateId: created.id, agendaSourceId: input.source.id, discoveredUrlId: input.discoveredUrlId, sourceUrl: input.candidate.canonicalUrl, sourceRole: "PRIMARY", contentHash: input.firstHash, confidence: input.confidence.overallConfidence } });
    await tx.extractedEventField.createMany({ data: Object.entries(input.candidate.fields).map(([fieldName, field]) => ({ candidateId: created.id, fieldName, value: toNullableJson(field.value), status: field.status, confidence: field.confidence, sourceUrl: field.sourceUrl, sourceType: field.sourceType, extractionMethod: field.extractionMethod, evidence: field.evidence, collectionPass: 1, extractedAt: new Date(field.extractedAt) })) });
    for (const item of input.media) {
      await tx.mediaCandidate.upsert({
        where: { type_url_sourceUrl: { type: item.type, url: item.url, sourceUrl: item.sourceUrl } },
        create: { candidateId: created.id, venueId: input.candidate.venueId, agendaSourceId: input.source.id, type: item.type, url: item.url, sourceUrl: item.sourceUrl, confidence: item.confidence, discoveryMethod: item.discoveryMethod, possibleFavicon: item.possibleFavicon, mimeType: item.validation.mimeType, width: item.validation.width, height: item.validation.height, aspectRatio: item.validation.width && item.validation.height ? item.validation.width / item.validation.height : null, contentHash: item.validation.contentHash, status: item.validation.valid ? "VALIDATED" : "UNAVAILABLE", rightsStatus: "RIGHTS_UNVERIFIED" },
        update: { candidateId: created.id, confidence: item.confidence, mimeType: item.validation.mimeType, width: item.validation.width, height: item.validation.height, contentHash: item.validation.contentHash, status: item.validation.valid ? "VALIDATED" : "UNAVAILABLE" },
      });
    }
    let draftId: string | null = null;
    let draftCreated = false;
    let autoPublished = false;
    if (!["REJECTED", "STALE", "DUPLICATE"].includes(input.outcome)) {
      const existing = fingerprint ? await tx.importedEventDraft.findFirst({ where: { deduplicationKey: fingerprint, agendaSourceId: input.source.id, status: { in: ["DRAFT", "PENDING_REVIEW", "POSSIBLE_DUPLICATE", "NEEDS_CORRECTION"] } } }) : null;
      const data = {
        venueId: input.candidate.venueId,
        title: input.candidate.title!,
        normalizedTitle: input.candidate.normalizedTitle ?? normalizeEventTitle(input.candidate.title!),
        description: input.candidate.description,
        startAt: dateOrNull(input.candidate.startAt),
        endAt: dateOrNull(input.candidate.endAt),
        lastEntryAt: dateOrNull(input.candidate.lastEntryAt),
        hasOpenBar: input.candidate.hasOpenBar ?? false,
        openBarDescription: input.candidate.openBarDescription,
        openBarStartAt: dateOrNull(input.candidate.openBarStartAt),
        openBarEndAt: dateOrNull(input.candidate.openBarEndAt),
        timezone: input.candidate.timezone,
        priceMin: input.candidate.priceMin,
        priceMax: input.candidate.priceMax,
        isFree: input.candidate.isFree,
        externalUrl: input.candidate.ticketUrl,
        sourceUrl: input.candidate.canonicalUrl,
        confidence: input.confidence.overallConfidence / 100,
        rawPayload: toAuditJson({ discoveryCandidateId: created.id, fields: input.candidate.fields, uncertainty: { hasOpenBar: input.candidate.hasOpenBar === null, isFree: input.candidate.isFree === null } }),
        rawPayloadExpiresAt: new Date(Date.now() + 90 * 86_400_000),
        status: input.duplicate ? "POSSIBLE_DUPLICATE" as const : "PENDING_REVIEW" as const,
        deduplicationKey: fingerprint,
        duplicateEventId: input.duplicate?.kind === "EVENT" ? input.duplicate.id : null,
        validationIssues: toNullableJson({ warnings: input.candidate.warnings, criticalWarnings: input.candidate.criticalWarnings, confidenceBlockers: input.confidence.blockers }),
      };
      const draft = existing ? await tx.importedEventDraft.update({ where: { id: existing.id }, data }) : await tx.importedEventDraft.create({ data: { agendaSourceId: input.source.id, ...data } });
      draftId = draft.id;
      draftCreated = !existing;
      await tx.eventCandidate.update({ where: { id: created.id }, data: { draftId, status: "DRAFT_CREATED" } });
      await tx.draftReviewHistory.create({ data: { draftId, actorUserId: input.actorUserId ?? null, action: existing ? "DISCOVERY_DRAFT_UPDATE" : "DISCOVERY_DRAFT_CREATE", fromStatus: existing?.status ?? null, toStatus: draft.status } });
      if (input.actorUserId) await writeAudit(tx, { actorUserId: input.actorUserId, action: existing ? "DISCOVERY_DRAFT_UPDATE" : "DISCOVERY_DRAFT_CREATE", entityType: "ImportedEventDraft", entityId: draftId, metadata: { candidateId: created.id, confidence: input.confidence.overallConfidence } });
      if (input.outcome === "ELIGIBLE_FOR_AUTO_PUBLISH" && input.actorUserId) {
        await publishEditorialDraft(tx, { draftId, actorUserId: input.actorUserId });
        await tx.eventCandidate.update({ where: { id: created.id }, data: { status: "AUTO_PUBLISHED" } });
        autoPublished = true;
      }
    }
    return { candidateId: created.id, draftId, draftCreated, autoPublished };
  }, { timeout: 60_000 });
}

async function findDuplicate(client: PrismaClient, candidate: NormalizedEventCandidate): Promise<{ id: string; kind: "EVENT" | "CANDIDATE" } | null> {
  if (!candidate.venueId || !candidate.title || !candidate.startAt) return null;
  const fingerprint = createCandidateFingerprint({ venueId: candidate.venueId, title: candidate.title, startAt: candidate.startAt, timezone: candidate.timezone });
  const event = await client.event.findFirst({ where: { deduplicationKey: fingerprint }, select: { id: true } });
  if (event) return { id: event.id, kind: "EVENT" };
  const existing = await client.eventCandidate.findFirst({ where: { fingerprint, status: { notIn: ["REJECTED", "ERROR"] } }, select: { id: true } });
  if (existing) return { id: existing.id, kind: "CANDIDATE" };
  const start = new Date(candidate.startAt);
  const fuzzyFingerprint = createFuzzyFingerprint(candidate.title);
  const fuzzyCandidate = await client.eventCandidate.findFirst({ where: { venueId: candidate.venueId, fuzzyFingerprint, startAt: { gte: new Date(start.getTime() - 12 * 60 * 60_000), lte: new Date(start.getTime() + 12 * 60 * 60_000) }, status: { notIn: ["REJECTED", "ERROR"] } }, select: { id: true } });
  if (fuzzyCandidate) return { id: fuzzyCandidate.id, kind: "CANDIDATE" };
  const nearbyEvents = await client.event.findMany({ where: { venueId: candidate.venueId, startAt: { gte: new Date(start.getTime() - 12 * 60 * 60_000), lte: new Date(start.getTime() + 12 * 60 * 60_000) } }, select: { id: true, title: true }, take: 20 });
  const comparable = normalizeComparableTitle(candidate.title);
  const fuzzyEvent = nearbyEvents.find((item) => normalizeComparableTitle(item.title) === comparable);
  return fuzzyEvent ? { id: fuzzyEvent.id, kind: "EVENT" } : null;
}

async function persistStandaloneMedia(client: PrismaClient, source: SourceRecord, media: Array<ReturnType<typeof extractMediaCandidates>[number] & { validation: ImageValidationResult }>) {
  for (const item of media) {
    await client.mediaCandidate.upsert({
      where: { type_url_sourceUrl: { type: item.type, url: item.url, sourceUrl: item.sourceUrl } },
      create: { venueId: source.venueId, agendaSourceId: source.id, type: item.type, url: item.url, sourceUrl: item.sourceUrl, confidence: item.confidence, discoveryMethod: item.discoveryMethod, possibleFavicon: item.possibleFavicon, mimeType: item.validation.mimeType, width: item.validation.width, height: item.validation.height, aspectRatio: item.validation.width && item.validation.height ? item.validation.width / item.validation.height : null, contentHash: item.validation.contentHash, status: item.validation.valid ? "VALIDATED" : "UNAVAILABLE", rightsStatus: "RIGHTS_UNVERIFIED" },
      update: { confidence: item.confidence, mimeType: item.validation.mimeType, width: item.validation.width, height: item.validation.height, contentHash: item.validation.contentHash, status: item.validation.valid ? "VALIDATED" : "UNAVAILABLE" },
    });
  }
}

function candidateSnapshot(candidate: NormalizedEventCandidate) {
  return { venueId: candidate.venueId, title: candidate.normalizedTitle, startAt: candidate.startAt, endAt: candidate.endAt, lastEntryAt: candidate.lastEntryAt, isFree: candidate.isFree, priceMin: candidate.priceMin, priceMax: candidate.priceMax, ticketUrl: candidate.ticketUrl, hasOpenBar: candidate.hasOpenBar, openBarDescription: candidate.openBarDescription, openBarStartAt: candidate.openBarStartAt, openBarEndAt: candidate.openBarEndAt };
}
function dateOrNull(value: string | null): Date | null { return value ? new Date(value) : null; }
function toNullableJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull { return value === null || value === undefined ? Prisma.JsonNull : toAuditJson(value); }
function jsonStringArray(value: Prisma.JsonValue | null): string[] { return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []; }
function isSocialUrl(value: string) { try { return /(^|\.)(instagram\.com|facebook\.com|fb\.com)$/i.test(new URL(value).hostname); } catch { return true; } }
async function markSourceSuccess(client: PrismaClient, id: string, hash: string, persist: boolean) { if (persist) await client.agendaSource.update({ where: { id }, data: { lastSuccessfulRunAt: new Date(), consecutiveFailures: 0, lastContentHash: hash } }); }
