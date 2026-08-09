import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/features/audit/audit";
import { assertDraftTransition } from "./policies";

export async function publishEditorialDraft(
  tx: Prisma.TransactionClient,
  input: { draftId: string; actorUserId: string; existingEventId?: string },
): Promise<string> {
  const draft = await tx.importedEventDraft.findUnique({
    where: { id: input.draftId },
    include: { agendaSource: true },
  });
  if (!draft || !draft.venueId || !draft.startAt || draft.isFree === null) throw new Error("Rascunho incompleto");
  assertDraftTransition(draft.status, "APPROVED");
  let eventId = input.existingEventId;
  if (!eventId) {
    const base = draft.normalizedTitle.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "evento";
    const event = await tx.event.create({
      data: {
        venueId: draft.venueId,
        title: draft.title,
        normalizedTitle: draft.normalizedTitle,
        slug: `${base}-${draft.id.slice(-6)}`,
        description: draft.description,
        startAt: draft.startAt,
        endAt: draft.endAt,
        lastEntryAt: draft.lastEntryAt,
        hasOpenBar: draft.hasOpenBar,
        openBarDescription: draft.openBarDescription,
        openBarStartAt: draft.openBarStartAt,
        openBarEndAt: draft.openBarEndAt,
        timezone: draft.timezone,
        priceMin: draft.priceMin,
        priceMax: draft.priceMax,
        isFree: draft.isFree,
        externalUrl: draft.externalUrl,
        status: "PUBLISHED",
        deduplicationKey: draft.deduplicationKey ?? draft.id,
        createdById: draft.submittedById,
        approvedById: input.actorUserId,
        publishedAt: new Date(),
      },
    });
    eventId = event.id;
    const tags = Array.isArray(draft.tagData) ? (draft.tagData as Array<{ tagId: string; weight: number }>) : [];
    if (tags.length) await tx.eventTag.createMany({ data: tags.map((tag) => ({ eventId: event.id, tagId: tag.tagId, weight: tag.weight })), skipDuplicates: true });
  } else if (!(await tx.event.findUnique({ where: { id: eventId }, select: { id: true } }))) {
    throw new Error("Evento existente inválido");
  }
  const existingPrimary = input.existingEventId ? await tx.eventSource.findFirst({ where: { eventId, isPrimary: true } }) : null;
  await tx.eventSource.upsert({
    where: { eventId_agendaSourceId: { eventId, agendaSourceId: draft.agendaSourceId } },
    create: { eventId, agendaSourceId: draft.agendaSourceId, sourceUrl: draft.sourceUrl, confidence: draft.confidence, isPrimary: !existingPrimary, lastVerifiedAt: new Date() },
    update: { sourceUrl: draft.sourceUrl, confidence: draft.confidence, lastVerifiedAt: new Date() },
  });
  await tx.importedEventDraft.update({ where: { id: input.draftId }, data: { status: "PUBLISHED", publishedEventId: eventId, reviewedById: input.actorUserId, reviewedAt: new Date() } });
  await tx.draftReviewHistory.create({ data: { draftId: input.draftId, actorUserId: input.actorUserId, action: input.existingEventId ? "LINK_EXISTING" : "APPROVE_PUBLISH", fromStatus: draft.status, toStatus: "PUBLISHED" } });
  await writeAudit(tx, { actorUserId: input.actorUserId, action: input.existingEventId ? "DRAFT_LINK_EVENT" : "DRAFT_PUBLISH", entityType: "ImportedEventDraft", entityId: input.draftId, before: draft, after: { publishedEventId: eventId } });
  return eventId;
}
