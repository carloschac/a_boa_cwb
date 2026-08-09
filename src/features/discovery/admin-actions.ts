"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { writeAudit } from "@/features/audit/audit";
import { getPrisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import { discoverySettingsInputSchema } from "./domain/validation";
import { runDiscoveryPipeline } from "./pipeline/discovery-pipeline";
import { verifyCandidateWithAi } from "./ai/verification-service";

const sourceSchema = z.object({
  id: z.string().optional(),
  venueId: z.string().min(1),
  name: z.string().trim().min(2).max(160),
  type: z.enum(["OFFICIAL_WEBSITE", "TICKETING"]),
  sourceUrl: z.url().refine((url) => /^https?:/.test(url), "Use HTTP ou HTTPS"),
  status: z.enum(["ACTIVE", "PAUSED", "DISABLED"]),
  trustLevel: z.enum(["OFFICIAL_VENUE", "OFFICIAL_ORGANIZER", "AUTHORIZED_TICKETING", "KNOWN_TICKETING", "SOCIAL_OFFICIAL", "AGGREGATOR", "SEARCH_RESULT"]),
  allowAutoPublish: z.boolean(),
  requiresBrowser: z.boolean(),
  crawlFrequency: z.enum(["MANUAL", "DAILY", "WEEKLY", "MONTHLY"]),
  notes: z.string().trim().max(4_000).optional(),
});

const profileSchema = z.object({
  venueId: z.string().min(1),
  officialDomain: z.string().trim().max(255).optional(),
  homePageUrl: z.url().optional().or(z.literal("")),
  agendaPageUrl: z.url().optional().or(z.literal("")),
  aliases: z.string().max(2_000).optional(),
  allowedDomains: z.string().max(2_000).optional(),
  searchTerms: z.string().max(2_000).optional(),
});

export async function updateDiscoverySettings(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = discoverySettingsInputSchema.parse(Object.fromEntries(formData));
  const db = getPrisma();
  const before = await db.discoverySettings.findUnique({ where: { id: "global" } });
  const after = await db.$transaction(async (tx) => {
    const saved = await tx.discoverySettings.upsert({
      where: { id: "global" },
      create: { id: "global", publicationMode: parsed.publicationMode, aiVerificationMode: parsed.aiVerificationMode, minimumSecondCheckDelayMs: parsed.minimumSecondCheckDelayMs, pastWindowDays: parsed.pastWindowDays, futureWindowDays: parsed.futureWindowDays, maxPagesPerRun: parsed.maxPagesPerRun, maxPagesPerDomain: parsed.maxPagesPerDomain, updatedById: admin.id },
      update: { publicationMode: parsed.publicationMode, aiVerificationMode: parsed.aiVerificationMode, minimumSecondCheckDelayMs: parsed.minimumSecondCheckDelayMs, pastWindowDays: parsed.pastWindowDays, futureWindowDays: parsed.futureWindowDays, maxPagesPerRun: parsed.maxPagesPerRun, maxPagesPerDomain: parsed.maxPagesPerDomain, updatedById: admin.id },
    });
    await writeAudit(tx, { actorUserId: admin.id, action: "DISCOVERY_SETTINGS_UPDATE", entityType: "DiscoverySettings", entityId: "global", before, after: saved });
    return saved;
  });
  revalidatePath("/admin/coleta/configuracoes");
  redirect(`/admin/coleta/configuracoes?success=${encodeURIComponent(`Configuração salva: ${after.publicationMode}`)}`);
}

export async function saveDiscoverySource(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = sourceSchema.parse({
    ...Object.fromEntries(formData),
    allowAutoPublish: formData.get("allowAutoPublish") === "on",
    requiresBrowser: formData.get("requiresBrowser") === "on",
  });
  const db = getPrisma();
  const before = parsed.id ? await db.agendaSource.findUnique({ where: { id: parsed.id } }) : null;
  if (parsed.allowAutoPublish && !["OFFICIAL_VENUE", "OFFICIAL_ORGANIZER", "AUTHORIZED_TICKETING"].includes(parsed.trustLevel)) throw new Error("Somente fontes qualificadas podem autorizar publicação automática");
  const after = await db.$transaction(async (tx) => {
    const data = { venueId: parsed.venueId, name: parsed.name, type: parsed.type, sourceUrl: parsed.sourceUrl, status: parsed.status, trustLevel: parsed.trustLevel, allowAutoPublish: parsed.allowAutoPublish, requiresBrowser: parsed.requiresBrowser, crawlFrequency: parsed.crawlFrequency, notes: parsed.notes || null, defaultConfidence: confidenceForTrust(parsed.trustLevel) };
    const saved = parsed.id ? await tx.agendaSource.update({ where: { id: parsed.id }, data }) : await tx.agendaSource.create({ data: { ...data, createdById: admin.id } });
    await writeAudit(tx, { actorUserId: admin.id, action: parsed.id ? "DISCOVERY_SOURCE_UPDATE" : "DISCOVERY_SOURCE_CREATE", entityType: "AgendaSource", entityId: saved.id, before, after: saved, metadata: { allowAutoPublish: parsed.allowAutoPublish } });
    return saved;
  });
  revalidatePath("/admin/coleta/fontes");
  redirect(`/admin/coleta/fontes?success=${encodeURIComponent(`Fonte ${after.name} salva`)}`);
}

export async function saveVenueSourceProfile(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = profileSchema.parse(Object.fromEntries(formData));
  const db = getPrisma();
  const before = await db.venueSourceProfile.findUnique({ where: { venueId: parsed.venueId } });
  const list = (value?: string) => value?.split(/[\n,]/).map((item) => item.trim()).filter(Boolean) ?? [];
  const after = await db.$transaction(async (tx) => {
    const data = { officialDomain: parsed.officialDomain || null, homePageUrl: parsed.homePageUrl || null, agendaPageUrl: parsed.agendaPageUrl || null, aliases: list(parsed.aliases), allowedDomains: list(parsed.allowedDomains), searchTerms: list(parsed.searchTerms) };
    const saved = await tx.venueSourceProfile.upsert({ where: { venueId: parsed.venueId }, create: { venueId: parsed.venueId, ...data }, update: data });
    await writeAudit(tx, { actorUserId: admin.id, action: "VENUE_SOURCE_PROFILE_UPDATE", entityType: "VenueSourceProfile", entityId: saved.id, before, after: saved });
    return saved;
  });
  revalidatePath("/admin/coleta/fontes");
  redirect(`/admin/coleta/fontes?success=${encodeURIComponent(`Perfil de coleta salvo: ${after.id}`)}`);
}

export async function executeSourceDryRun(formData: FormData) {
  await requireAdmin();
  const sourceId = z.string().min(1).parse(formData.get("sourceId"));
  const report = await runDiscoveryPipeline({ client: getPrisma(), sourceIds: [sourceId], dryRun: true, persist: false, ...(process.env.NODE_ENV === "production" ? {} : { secondCheckDelayMs: 200 }) });
  redirect(`/admin/coleta/fontes?success=${encodeURIComponent(`Dry-run: ${report.candidates} candidato(s), ${report.failures.length} falha(s), nenhum dado persistido`)}`);
}

export async function executeSourceCollection(formData: FormData) {
  const admin = await requireAdmin();
  const sourceId = z.string().min(1).parse(formData.get("sourceId"));
  const report = await runDiscoveryPipeline({ client: getPrisma(), sourceIds: [sourceId], dryRun: false, persist: true, actorUserId: admin.id, ...(process.env.NODE_ENV === "production" ? {} : { secondCheckDelayMs: 200 }) });
  revalidatePath("/admin/coleta");
  redirect(`/admin/coleta/execucoes/${report.runId}`);
}

export async function executeAiVerification(formData: FormData) {
  const admin = await requireAdmin();
  const candidateId = z.string().min(1).parse(formData.get("candidateId"));
  const force = formData.get("force") === "CONFIRMAR";
  await verifyCandidateWithAi({ client: getPrisma(), candidateId, actorUserId: admin.id, force });
  revalidatePath(`/admin/coleta/candidatos/${candidateId}`);
}

export async function updateCandidateStatus(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = z.object({ candidateId: z.string().min(1), status: z.enum(["DUPLICATE", "REJECTED", "READY_FOR_REVIEW"]) }).parse(Object.fromEntries(formData));
  const db = getPrisma();
  const before = await db.eventCandidate.findUniqueOrThrow({ where: { id: parsed.candidateId } });
  const after = await db.eventCandidate.update({ where: { id: parsed.candidateId }, data: { status: parsed.status, fullyVerified: parsed.status === "READY_FOR_REVIEW" ? before.fullyVerified : false } });
  await writeAudit(db, { actorUserId: admin.id, action: `DISCOVERY_CANDIDATE_${parsed.status}`, entityType: "EventCandidate", entityId: after.id, before, after });
  revalidatePath(`/admin/coleta/candidatos/${after.id}`);
}

export async function createCandidateDraft(formData: FormData) {
  const admin = await requireAdmin();
  const candidateId = z.string().min(1).parse(formData.get("candidateId"));
  const db = getPrisma();
  const candidate = await db.eventCandidate.findUnique({ where: { id: candidateId }, include: { sources: { orderBy: { confidence: "desc" } }, fields: true } });
  if (!candidate || !candidate.title || !candidate.venueId) throw new Error("Candidato sem título ou estabelecimento");
  if (candidate.draftId) return;
  const source = candidate.sources[0];
  if (!source?.agendaSourceId) throw new Error("Candidato sem fonte editorial");
  await db.$transaction(async (tx) => {
    const draft = await tx.importedEventDraft.create({ data: { agendaSourceId: source.agendaSourceId!, venueId: candidate.venueId, title: candidate.title!, normalizedTitle: candidate.normalizedTitle ?? candidate.title!.toLowerCase(), description: candidate.description, startAt: candidate.startAt, endAt: candidate.endAt, lastEntryAt: candidate.lastEntryAt, hasOpenBar: candidate.hasOpenBar ?? false, openBarDescription: candidate.openBarDescription, openBarStartAt: candidate.openBarStartAt, openBarEndAt: candidate.openBarEndAt, timezone: candidate.timezone, priceMin: candidate.priceMin, priceMax: candidate.priceMax, isFree: candidate.isFree, externalUrl: candidate.ticketUrl, sourceUrl: candidate.canonicalUrl, confidence: candidate.overallConfidence / 100, rawPayload: { discoveryCandidateId: candidate.id, fields: candidate.fields.map((field) => ({ name: field.fieldName, value: field.value, status: field.status, confidence: field.confidence })), uncertainty: { hasOpenBar: candidate.hasOpenBar === null, isFree: candidate.isFree === null } }, rawPayloadExpiresAt: new Date(Date.now() + 90 * 86_400_000), status: "PENDING_REVIEW", deduplicationKey: candidate.fingerprint, validationIssues: { warnings: candidate.warnings, criticalWarnings: candidate.criticalWarnings } } });
    await tx.eventCandidate.update({ where: { id: candidate.id }, data: { draftId: draft.id, status: "DRAFT_CREATED" } });
    await tx.draftReviewHistory.create({ data: { draftId: draft.id, actorUserId: admin.id, action: "DISCOVERY_MANUAL_DRAFT_CREATE", toStatus: "PENDING_REVIEW" } });
    await writeAudit(tx, { actorUserId: admin.id, action: "DISCOVERY_MANUAL_DRAFT_CREATE", entityType: "ImportedEventDraft", entityId: draft.id, metadata: { candidateId: candidate.id } });
  });
  revalidatePath(`/admin/coleta/candidatos/${candidateId}`);
}

export async function recheckCandidate(formData: FormData) {
  const admin = await requireAdmin();
  const candidateId = z.string().min(1).parse(formData.get("candidateId"));
  const candidate = await getPrisma().eventCandidate.findUnique({ where: { id: candidateId }, include: { sources: { where: { agendaSourceId: { not: null } }, orderBy: { confidence: "desc" }, take: 1 } } });
  const sourceId = candidate?.sources[0]?.agendaSourceId;
  if (!sourceId) throw new Error("Candidato sem fonte coletável");
  await runDiscoveryPipeline({ client: getPrisma(), sourceIds: [sourceId], dryRun: false, persist: true, actorUserId: admin.id, ...(process.env.NODE_ENV === "production" ? {} : { secondCheckDelayMs: 200 }) });
  revalidatePath(`/admin/coleta/candidatos/${candidateId}`);
}

export async function updateMediaCandidate(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = z.object({ mediaId: z.string().min(1), status: z.enum(["APPROVED", "REJECTED", "NEEDS_REVIEW"]) }).parse(Object.fromEntries(formData));
  const db = getPrisma();
  const before = await db.mediaCandidate.findUniqueOrThrow({ where: { id: parsed.mediaId } });
  const after = await db.mediaCandidate.update({ where: { id: parsed.mediaId }, data: { status: parsed.status, rightsStatus: parsed.status === "APPROVED" ? "APPROVED" : parsed.status === "REJECTED" ? "REJECTED" : "RIGHTS_UNVERIFIED" } });
  await writeAudit(db, { actorUserId: admin.id, action: `DISCOVERY_MEDIA_${parsed.status}`, entityType: "MediaCandidate", entityId: after.id, before, after });
  revalidatePath("/admin/coleta/midias");
}

function confidenceForTrust(value: string) {
  return value.startsWith("OFFICIAL") || value === "AUTHORIZED_TICKETING" ? 1 : value === "KNOWN_TICKETING" ? 0.95 : value === "AGGREGATOR" ? 0.65 : 0.35;
}
