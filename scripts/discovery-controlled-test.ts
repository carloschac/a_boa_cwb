import dotenv from "dotenv";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { normalizeDatabaseUrl } from "../src/lib/db/connection-string";
import { runDiscoveryPipeline } from "../src/features/discovery/pipeline/discovery-pipeline";
import { verifyCandidateWithAi } from "../src/features/discovery/ai/verification-service";

dotenv.config({ path: [".env.local", ".env"], quiet: true });
const mainUrl = process.env.DATABASE_URL;
const testUrl = process.env.TEST_DATABASE_URL;
if (!mainUrl || !testUrl) throw new Error("DATABASE_URL e TEST_DATABASE_URL são obrigatórias");
if (mainUrl === testUrl || new URL(testUrl).pathname.slice(1).toLowerCase() === "neondb") throw new Error("Teste controlado recusado fora de um banco isolado");

const main = new pg.Pool({ connectionString: normalizeDatabaseUrl(mainUrl), max: 1 });
const test = new PrismaClient({ adapter: new PrismaPg({ connectionString: normalizeDatabaseUrl(testUrl) }) });
const suffix = randomUUID().slice(0, 8);
const fixture = { userId: randomUUID(), cityId: randomUUID(), neighborhoodId: randomUUID(), categoryId: randomUUID(), venueIds: [] as string[], sourceIds: [] as string[] };
let previousSettings: Awaited<ReturnType<typeof test.discoverySettings.findUnique>> = null;

async function executeControlledTest() {
try {
  const slugs = ["james-bar", "janela-bar-prudente", "ruina-bar", "pedrao-bar", "portal-kirin", "boteco-do-didi", "paradoja-karaoke-bar", "bar-do-alemao"];
  const result = await main.query<{ name: string; slug: string; externalUrl: string | null; sourceUrls: string[] }>(
    `select v.name,v.slug,v."externalUrl",array_remove(array_agg(s."sourceUrl"),null) as "sourceUrls" from "Venue" v left join "AgendaSource" s on s."venueId"=v.id where v.slug=any($1) group by v.id,v.name,v.slug,v."externalUrl" order by v.slug`,
    [slugs],
  );
  if (result.rows.length !== 8) throw new Error(`Esperados 8 estabelecimentos; encontrados ${result.rows.length}`);
  await test.user.create({ data: { id: fixture.userId, email: `controlled-discovery-${suffix}@example.test`, globalRole: "ADMIN" } });
  await test.city.create({ data: { id: fixture.cityId, name: "Curitiba Controlled Discovery", stateCode: "PR", slug: `controlled-city-${suffix}` } });
  await test.neighborhood.create({ data: { id: fixture.neighborhoodId, cityId: fixture.cityId, name: "Controlled", slug: `controlled-neighborhood-${suffix}` } });
  await test.category.create({ data: { id: fixture.categoryId, name: "Controlled", slug: `controlled-category-${suffix}` } });
  previousSettings = await test.discoverySettings.findUnique({ where: { id: "global" } });
  await test.discoverySettings.upsert({ where: { id: "global" }, create: { id: "global", publicationMode: "ALL_AS_DRAFT", aiVerificationMode: "MANUAL", minimumSecondCheckDelayMs: 200, maxPagesPerRun: 20, maxPagesPerDomain: 5, updatedById: fixture.userId }, update: { publicationMode: "ALL_AS_DRAFT", aiVerificationMode: "MANUAL", minimumSecondCheckDelayMs: 200, maxPagesPerRun: 20, maxPagesPerDomain: 5, updatedById: fixture.userId } });
  const sourceAudit: Array<{ venue: string; url: string; classification: string }> = [];
  for (const venue of result.rows) {
    const venueId = randomUUID(); fixture.venueIds.push(venueId);
    await test.venue.create({ data: { id: venueId, cityId: fixture.cityId, neighborhoodId: fixture.neighborhoodId, categoryId: fixture.categoryId, name: venue.name, slug: `controlled-${venue.slug}-${suffix}`, addressLine: "Cópia temporária para coleta controlada", externalUrl: venue.externalUrl, status: "PUBLISHED", publishedAt: new Date() } });
    const urls = [...new Set([venue.externalUrl, ...(venue.sourceUrls ?? [])].filter((url): url is string => Boolean(url)))];
    for (const url of urls) {
      const social = /(^|\.)(instagram\.com|facebook\.com)$/i.test(new URL(url).hostname.replace(/^www\./, ""));
      const sourceId = randomUUID(); fixture.sourceIds.push(sourceId);
      await test.agendaSource.create({ data: { id: sourceId, venueId, createdById: fixture.userId, name: social ? `Referência social ${venue.name}` : `Site oficial ${venue.name}`, type: social ? "SEARCH_DISCOVERY" : "OFFICIAL_WEBSITE", status: "ACTIVE", sourceUrl: url, defaultConfidence: social ? 0.85 : 1, trustLevel: social ? "SOCIAL_OFFICIAL" : "OFFICIAL_VENUE", allowAutoPublish: false, crawlFrequency: "MANUAL" } });
      sourceAudit.push({ venue: venue.name, url, classification: social ? "SOCIAL_REFERENCE_NOT_CRAWLED" : "OFFICIAL_WEBSITE" });
    }
  }

  const dryRun = await runDiscoveryPipeline({ client: test, sourceIds: fixture.sourceIds, dryRun: true, persist: false, now: new Date(), secondCheckDelayMs: 200, maxPages: 20 });
  const persisted = await runDiscoveryPipeline({ client: test, sourceIds: fixture.sourceIds, dryRun: false, persist: true, actorUserId: fixture.userId, now: new Date(), secondCheckDelayMs: 200, maxPages: 20 });
  const candidates = await test.eventCandidate.findMany({ where: { venueId: { in: fixture.venueIds } }, select: { id: true, title: true, status: true, overallConfidence: true, fullyVerified: true, startAt: true, draftId: true } });
  const media = await test.mediaCandidate.findMany({ where: { venueId: { in: fixture.venueIds } }, include: { venue: { select: { name: true } } } });
  let ai: Record<string, unknown> = { executed: false, reason: "Nenhum candidato mínimo disponível" };
  const eligible = candidates.find((candidate) => candidate.title && candidate.startAt);
  if (process.env.RUN_REAL_AI === "1" && process.env.ANTHROPIC_API_KEY && eligible) {
    const verification = await verifyCandidateWithAi({ client: test, candidateId: eligible.id, actorUserId: fixture.userId });
    ai = { executed: true, candidateId: eligible.id, status: verification.run.status, model: verification.run.model, effort: verification.run.effort, inputTokens: verification.run.inputTokens, outputTokens: verification.run.outputTokens, cacheReadTokens: verification.run.cacheReadTokens, durationMs: verification.run.durationMs, errorMessage: verification.run.errorMessage };
  }
  console.log(JSON.stringify({ sourceAudit, dryRun, persisted, candidates, media: media.map((item) => ({ venue: item.venue?.name, type: item.type, url: item.url, method: item.discoveryMethod, mimeType: item.mimeType, width: item.width, height: item.height, confidence: item.confidence, status: item.status, rightsStatus: item.rightsStatus, possibleFavicon: item.possibleFavicon })), ai }, null, 2));
} finally {
  await test.auditLog.deleteMany({ where: { actorUserId: fixture.userId } }).catch(() => undefined);
  await test.eventCandidate.deleteMany({ where: { venueId: { in: fixture.venueIds } } }).catch(() => undefined);
  await test.importedEventDraft.deleteMany({ where: { agendaSourceId: { in: fixture.sourceIds } } }).catch(() => undefined);
  await test.mediaCandidate.deleteMany({ where: { venueId: { in: fixture.venueIds } } }).catch(() => undefined);
  await test.crawlRun.deleteMany({ where: { triggeredById: fixture.userId } }).catch(() => undefined);
  await test.agendaSource.deleteMany({ where: { id: { in: fixture.sourceIds } } }).catch(() => undefined);
  await test.venue.deleteMany({ where: { id: { in: fixture.venueIds } } }).catch(() => undefined);
  await test.category.deleteMany({ where: { id: fixture.categoryId } }).catch(() => undefined);
  await test.neighborhood.deleteMany({ where: { id: fixture.neighborhoodId } }).catch(() => undefined);
  await test.city.deleteMany({ where: { id: fixture.cityId } }).catch(() => undefined);
  if (previousSettings) {
    await test.discoverySettings.update({ where: { id: "global" }, data: { publicationMode: previousSettings.publicationMode, aiVerificationMode: previousSettings.aiVerificationMode, minimumSecondCheckDelayMs: previousSettings.minimumSecondCheckDelayMs, pastWindowDays: previousSettings.pastWindowDays, futureWindowDays: previousSettings.futureWindowDays, maxPagesPerRun: previousSettings.maxPagesPerRun, maxPagesPerDomain: previousSettings.maxPagesPerDomain, updatedById: previousSettings.updatedById } }).catch(() => undefined);
  } else {
    await test.discoverySettings.deleteMany({ where: { id: "global" } }).catch(() => undefined);
  }
  await test.user.deleteMany({ where: { id: fixture.userId } }).catch(() => undefined);
  await test.$disconnect();
  await main.end();
}
}

executeControlledTest().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha no teste controlado");
  process.exitCode = 1;
});
