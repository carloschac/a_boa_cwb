import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { normalizeDatabaseUrl } from "@/lib/db/connection-string";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runDiscoveryPipeline } from "@/features/discovery/pipeline/discovery-pipeline";
import { verifyCandidateWithAi } from "@/features/discovery/ai/verification-service";
import type { EventVerificationProvider } from "@/features/discovery/ai/contracts";
import { EVENT_FIELD_NAMES } from "@/features/discovery/domain/types";
import { publishEditorialDraft } from "@/features/partner/editorial-publish-service";

dotenv.config({ path: ".env.local", quiet: true });
const testUrl = process.env.TEST_DATABASE_URL;
const describeDatabase = testUrl ? describe : describe.skip;

describeDatabase("event discovery pipeline persistence", () => {
  const suffix = randomUUID();
  const ids = { user: randomUUID(), city: randomUUID(), neighborhood: randomUUID(), venue: randomUUID(), source1: randomUUID(), source2: randomUUID() };
  let client: PrismaClient;
  let candidateId: string;
  let draftId: string;

  beforeAll(async () => {
    client = new PrismaClient({ adapter: new PrismaPg({ connectionString: normalizeDatabaseUrl(testUrl!) }) });
    await client.user.create({ data: { id: ids.user, email: `discovery-${suffix}@example.test`, globalRole: "ADMIN" } });
    await client.city.create({ data: { id: ids.city, name: "Curitiba Discovery", stateCode: "PR", slug: `discovery-city-${suffix}` } });
    await client.neighborhood.create({ data: { id: ids.neighborhood, cityId: ids.city, name: "Centro Discovery", slug: `discovery-neighborhood-${suffix}` } });
    await client.venue.create({ data: { id: ids.venue, cityId: ids.city, neighborhoodId: ids.neighborhood, name: "Casa Discovery", slug: `discovery-venue-${suffix}`, addressLine: "Rua Teste", status: "PUBLISHED", publishedAt: new Date() } });
    await client.agendaSource.createMany({ data: [
      { id: ids.source1, venueId: ids.venue, createdById: ids.user, name: "Site oficial A", type: "OFFICIAL_WEBSITE", status: "ACTIVE", sourceUrl: "https://example.test/event-a", defaultConfidence: 1, trustLevel: "OFFICIAL_VENUE" },
      { id: ids.source2, venueId: ids.venue, createdById: ids.user, name: "Site oficial B", type: "OFFICIAL_WEBSITE", status: "ACTIVE", sourceUrl: "https://example.test/event-b", defaultConfidence: 1, trustLevel: "OFFICIAL_VENUE" },
    ] });
    await client.discoverySettings.upsert({ where: { id: "global" }, create: { id: "global", publicationMode: "ALL_AS_DRAFT", aiVerificationMode: "MANUAL", minimumSecondCheckDelayMs: 0, updatedById: ids.user }, update: { publicationMode: "ALL_AS_DRAFT", aiVerificationMode: "MANUAL", minimumSecondCheckDelayMs: 0, updatedById: ids.user } });
  });

  afterAll(async () => {
    await client.auditLog.deleteMany({ where: { actorUserId: ids.user } });
    await client.eventSource.deleteMany({ where: { agendaSourceId: { in: [ids.source1, ids.source2] } } });
    await client.event.deleteMany({ where: { venueId: ids.venue } });
    await client.eventCandidate.deleteMany({ where: { venueId: ids.venue } });
    await client.importedEventDraft.deleteMany({ where: { agendaSourceId: { in: [ids.source1, ids.source2] } } });
    await client.crawlRun.deleteMany({ where: { agendaSourceId: { in: [ids.source1, ids.source2] } } });
    await client.agendaSource.deleteMany({ where: { id: { in: [ids.source1, ids.source2] } } });
    await client.venue.delete({ where: { id: ids.venue } });
    await client.neighborhood.delete({ where: { id: ids.neighborhood } });
    await client.city.delete({ where: { id: ids.city } });
    await client.user.delete({ where: { id: ids.user } });
    await client.$disconnect();
  });

  it("persists evidence, second check and one editorial draft", async () => {
    const report = await runDiscoveryPipeline({ client, sourceIds: [ids.source1], dryRun: false, persist: true, actorUserId: ids.user, now: new Date("2026-08-05T12:00:00Z"), secondCheckDelayMs: 0, robotsChecker: async () => true, pageFetcher: mockPage });
    expect(report).toMatchObject({ candidates: 1, fullyVerified: 1, draftsCreated: 1, autoPublished: 0 });
    const candidate = await client.eventCandidate.findFirstOrThrow({ where: { venueId: ids.venue }, include: { fields: true, sources: true, draft: true } });
    expect(candidate.secondCheckStatus).toBe("MATCHED");
    expect(candidate.fields.length).toBeGreaterThanOrEqual(4);
    expect(candidate.draft).toMatchObject({ status: "PENDING_REVIEW", endAt: null, priceMin: null, hasOpenBar: false });
    expect(candidate.draft?.rawPayload).toEqual(expect.objectContaining({ uncertainty: expect.objectContaining({ hasOpenBar: true }) }));
    candidateId = candidate.id;
    draftId = candidate.draftId!;
  });

  it("merges a corroborating source without creating another candidate or draft", async () => {
    await runDiscoveryPipeline({ client, sourceIds: [ids.source2], dryRun: false, persist: true, actorUserId: ids.user, now: new Date("2026-08-05T12:00:00Z"), secondCheckDelayMs: 0, robotsChecker: async () => true, pageFetcher: mockPage });
    expect(await client.eventCandidate.count({ where: { venueId: ids.venue } })).toBe(1);
    expect(await client.eventCandidateSource.count({ where: { candidateId } })).toBe(2);
    expect(await client.importedEventDraft.count({ where: { venueId: ids.venue } })).toBe(1);
  });

  it("persists mocked AI usage without completing absent fields", async () => {
    const fields = Object.fromEntries(EVENT_FIELD_NAMES.map((name) => [name, { status: name === "endAt" ? "NOT_FOUND" : "CONFIRMED", candidateValue: null, sourceValue: null, evidence: name === "endAt" ? null : "explicit", explanation: name === "endAt" ? "Ausente" : "Confirmado" }])) as never;
    const provider: EventVerificationProvider = { name: "MOCK", async verify() { return { model: "mock", effort: "medium", result: { fields, criticalConflicts: [], warnings: ["Encerramento ausente"], summary: "Corroboração parcial", recommendation: "CORROBORATED" }, usage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheCreationTokens: 0, stopReason: "end_turn", requestId: "mock-request" } }; } };
    const result = await verifyCandidateWithAi({ client, candidateId, actorUserId: ids.user, provider });
    expect(result.run).toMatchObject({ provider: "MOCK", status: "PASSED", inputTokens: 100, outputTokens: 50 });
    const candidate = await client.eventCandidate.findUniqueOrThrow({ where: { id: candidateId } });
    expect(candidate.endAt).toBeNull();
  });

  it("publishes only through the shared editorial service", async () => {
    const eventId = await client.$transaction((tx) => publishEditorialDraft(tx, { draftId, actorUserId: ids.user }));
    const [event, draft, source] = await Promise.all([
      client.event.findUniqueOrThrow({ where: { id: eventId } }),
      client.importedEventDraft.findUniqueOrThrow({ where: { id: draftId } }),
      client.eventSource.findFirstOrThrow({ where: { eventId, agendaSourceId: ids.source1 } }),
    ]);
    expect(event.status).toBe("PUBLISHED");
    expect(draft.status).toBe("PUBLISHED");
    expect(source.isPrimary).toBe(true);
  });

  it("auto-publishes a fully verified candidate only when both global and source policies allow it", async () => {
    await client.discoverySettings.update({ where: { id: "global" }, data: { publicationMode: "AUTO_PUBLISH_FULLY_VERIFIED" } });
    await client.agendaSource.update({ where: { id: ids.source1 }, data: { allowAutoPublish: true, sourceUrl: "https://example.test/auto-event" } });
    try {
      const report = await runDiscoveryPipeline({ client, sourceIds: [ids.source1], dryRun: false, persist: true, actorUserId: ids.user, now: new Date("2026-08-05T12:00:00Z"), secondCheckDelayMs: 0, robotsChecker: async () => true, pageFetcher: mockAutoPage });
      expect(report.autoPublished).toBe(1);
      const event = await client.event.findFirstOrThrow({ where: { venueId: ids.venue, title: "Evento Auto Discovery" } });
      const autoCandidate = await client.eventCandidate.findFirstOrThrow({ where: { venueId: ids.venue, title: "Evento Auto Discovery" }, include: { draft: true } });
      expect(event.status).toBe("PUBLISHED");
      expect(autoCandidate).toMatchObject({ status: "AUTO_PUBLISHED", fullyVerified: true, draft: { status: "PUBLISHED" } });
    } finally {
      await client.discoverySettings.update({ where: { id: "global" }, data: { publicationMode: "ALL_AS_DRAFT" } });
      await client.agendaSource.update({ where: { id: ids.source1 }, data: { allowAutoPublish: false, sourceUrl: "https://example.test/event-a" } });
    }
  });
});

async function mockPage(url: string) {
  const body = `<script type="application/ld+json">{"@type":"Event","name":"Evento Discovery","startDate":"2026-08-20T20:00:00-03:00","location":{"@type":"Place","name":"Casa Discovery","address":"Rua Teste"},"isAccessibleForFree":true}</script>`;
  return { requestedUrl: url, finalUrl: url, canonicalUrl: url, status: 200, contentType: "text/html", contentLength: body.length, contentHash: "same-content", etag: null, lastModified: null, body, fetchedAt: "2026-08-05T12:00:00Z", redirects: [] };
}

async function mockAutoPage(url: string) {
  const body = `<script type="application/ld+json">{"@type":"Event","name":"Evento Auto Discovery","startDate":"2026-09-20T20:00:00-03:00","location":{"@type":"Place","name":"Casa Discovery","address":"Rua Teste"},"isAccessibleForFree":true}</script>`;
  return { requestedUrl: url, finalUrl: url, canonicalUrl: url, status: 200, contentType: "text/html", contentLength: body.length, contentHash: "same-auto-content", etag: null, lastModified: null, body, fetchedAt: "2026-08-05T12:00:00Z", redirects: [] };
}
