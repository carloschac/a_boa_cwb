import dotenv from "dotenv";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

dotenv.config({ path: ".env.local" });
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL ausente");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.replace("sslmode=require", "sslmode=verify-full") }) });
const rollback = "PARTNER_FLOW_VALIDATED_ROLLBACK";

async function main() { try {
  await prisma.$transaction(async (tx) => {
    const venue = await tx.venue.findFirstOrThrow({ where: { status: "PUBLISHED" } });
    const admin = await tx.user.findFirstOrThrow({ where: { globalRole: "ADMIN" } });
    const user = await tx.user.create({ data: { email: `validation-${randomUUID()}@aboacwb.local`, name: "Validação Etapa 4" } });
    const claim = await tx.venueClaim.create({ data: { venueId: venue.id, claimantUserId: user.id, relationshipType: "MANAGER", justification: "Validação transacional da representação do estabelecimento.", evidence: ["Evidência textual de validação"] } });
    const membership = await tx.venueMembership.create({ data: { venueId: venue.id, userId: user.id, role: "EDITOR", status: "ACTIVE", originClaimId: claim.id } });
    await tx.venueClaim.update({ where: { id: claim.id }, data: { status: "APPROVED", reviewedById: admin.id, reviewedAt: new Date(), reviewNotes: "Aprovado na validação" } });
    const source = await tx.agendaSource.create({ data: { venueId: venue.id, name: "Fonte de validação", type: "VENUE_MANUAL", status: "ACTIVE", defaultConfidence: 0.8, createdById: user.id } });
    const start = new Date(Date.now() + 14 * 86_400_000);
    const key = randomUUID().replaceAll("-", "");
    const draft = await tx.importedEventDraft.create({ data: { agendaSourceId: source.id, venueId: venue.id, submittedById: user.id, title: "Evento de validação transacional", normalizedTitle: "evento de validacao transacional", startAt: start, timezone: "America/Sao_Paulo", isFree: true, confidence: 0.8, status: "PENDING_REVIEW", submittedAt: new Date(), deduplicationKey: key, tagData: [] } });
    await tx.draftReviewHistory.create({ data: { draftId: draft.id, actorUserId: admin.id, action: "NEEDS_CORRECTION", fromStatus: "PENDING_REVIEW", toStatus: "NEEDS_CORRECTION", reason: "Ajustar descrição" } });
    await tx.importedEventDraft.update({ where: { id: draft.id }, data: { status: "NEEDS_CORRECTION", reviewNotes: "Ajustar descrição", reviewedById: admin.id, reviewedAt: new Date() } });
    await tx.draftReviewHistory.create({ data: { draftId: draft.id, actorUserId: user.id, action: "RESUBMIT", fromStatus: "NEEDS_CORRECTION", toStatus: "PENDING_REVIEW" } });
    await tx.importedEventDraft.update({ where: { id: draft.id }, data: { status: "PENDING_REVIEW", description: "Descrição corrigida", submittedAt: new Date() } });
    const event = await tx.event.create({ data: { venueId: venue.id, title: draft.title, normalizedTitle: draft.normalizedTitle, slug: `validacao-${randomUUID()}`, description: "Descrição corrigida", startAt: start, timezone: draft.timezone, isFree: true, status: "PUBLISHED", deduplicationKey: key, createdById: user.id, approvedById: admin.id, publishedAt: new Date() } });
    await tx.eventSource.create({ data: { eventId: event.id, agendaSourceId: source.id, confidence: 0.8, isPrimary: true, lastVerifiedAt: new Date() } });
    await tx.importedEventDraft.update({ where: { id: draft.id }, data: { status: "PUBLISHED", publishedEventId: event.id, reviewedById: admin.id, reviewedAt: new Date() } });
    await tx.auditLog.create({ data: { actorUserId: admin.id, action: "DRAFT_PUBLISH", entityType: "ImportedEventDraft", entityId: draft.id } });
    await tx.venueMembership.update({ where: { id: membership.id }, data: { status: "REVOKED" } });
    const [primaryCount, auditCount, published] = await Promise.all([tx.eventSource.count({ where: { eventId: event.id, isPrimary: true } }), tx.auditLog.count({ where: { entityId: draft.id } }), tx.importedEventDraft.findUniqueOrThrow({ where: { id: draft.id } })]);
    if (primaryCount !== 1 || auditCount < 1 || published.status !== "PUBLISHED" || published.publishedEventId !== event.id) throw new Error("Falha nas invariantes do fluxo");
    throw new Error(rollback);
  });
} catch (error) {
  if (error instanceof Error && error.message === rollback) console.log("Fluxo transacional da Etapa 4 validado; dados de teste revertidos.");
  else throw error;
} finally { await prisma.$disconnect(); } }
void main();
