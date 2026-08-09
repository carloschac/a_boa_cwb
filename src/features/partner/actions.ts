"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { writeAudit, toAuditJson } from "@/features/audit/audit";
import { buildEventData } from "@/features/events/event-domain";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getPrisma } from "@/lib/db/prisma";
import {
  actionError,
  checked,
  optionalText,
  text,
  withMessage,
} from "@/features/admin/form-utils";
import {
  assertClaimEligibility,
  assertDraftEditable,
  assertDraftTransition,
  requireUser,
  requireVenueMembership,
} from "./authorization";
import { draftInput } from "./form-data";
import { claimSchema, partnerDraftSchema } from "./validation";
import { publishEditorialDraft } from "./editorial-publish-service";

export async function createClaim(formData: FormData) {
  const user = await requireUser();
  try {
    const input = claimSchema.parse({
      venueId: text(formData, "venueId"),
      relationshipType: text(formData, "relationshipType"),
      justification: text(formData, "justification"),
      evidence: text(formData, "evidence")
        .split(/\r?\n/)
        .map((v) => v.trim())
        .filter(Boolean),
    });
    const db = getPrisma();
    const [pending, membership] = await Promise.all([
      db.venueClaim.findFirst({
        where: {
          venueId: input.venueId,
          claimantUserId: user.id,
          status: "PENDING",
        },
      }),
      db.venueMembership.findUnique({
        where: { venueId_userId: { venueId: input.venueId, userId: user.id } },
      }),
    ]);
    assertClaimEligibility({
      hasPendingClaim: Boolean(pending),
      hasActiveMembership: membership?.status === "ACTIVE",
    });
    const claim = await db.venueClaim.create({
      data: {
        ...input,
        evidence: toAuditJson(input.evidence),
        claimantUserId: user.id,
      },
    });
    await writeAudit(db, {
      actorUserId: user.id,
      action: "CLAIM_CREATE",
      entityType: "VenueClaim",
      entityId: claim.id,
      after: claim,
    });
    redirect(
      withMessage(
        "/parceiro/reivindicacoes",
        "success",
        "Reivindicação enviada",
      ),
    );
  } catch (e) {
    if ((e as { digest?: string }).digest) throw e;
    redirect(
      withMessage(
        "/parceiro/reivindicar",
        "error",
        e instanceof Error ? e.message : actionError(e),
      ),
    );
  }
}
export async function cancelClaim(id: string) {
  const user = await requireUser();
  const db = getPrisma();
  const claim = await db.venueClaim.findFirst({
    where: { id, claimantUserId: user.id, status: "PENDING" },
  });
  if (!claim) throw new Error("Reivindicação não pode ser cancelada");
  const updated = await db.venueClaim.update({
    where: { id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  await writeAudit(db, {
    actorUserId: user.id,
    action: "CLAIM_CANCEL",
    entityType: "VenueClaim",
    entityId: id,
    before: claim,
    after: updated,
  });
  revalidatePath("/parceiro/reivindicacoes");
}
export async function reviewClaim(
  id: string,
  decision: "APPROVED" | "REJECTED" | "CANCELLED",
  notes: string,
) {
  const admin = await requireAdmin();
  if (decision === "REJECTED" && !notes.trim())
    throw new Error("Justificativa obrigatória");
  await getPrisma().$transaction(async (tx) => {
    const claim = await tx.venueClaim.findUnique({ where: { id } });
    if (!claim || claim.status !== "PENDING")
      throw new Error("Reivindicação já processada");
    let membershipId: string | undefined;
    if (decision === "APPROVED") {
      const existing = await tx.venueMembership.findUnique({
        where: {
          venueId_userId: {
            venueId: claim.venueId,
            userId: claim.claimantUserId,
          },
        },
      });
      const membership = existing
        ? await tx.venueMembership.update({
            where: { id: existing.id },
            data: {
              status: "ACTIVE",
              role: "EDITOR",
              originClaimId: id,
              notes,
            },
          })
        : await tx.venueMembership.create({
            data: {
              venueId: claim.venueId,
              userId: claim.claimantUserId,
              role: "EDITOR",
              status: "ACTIVE",
              originClaimId: id,
              notes,
            },
          });
      membershipId = membership.id;
      await writeAudit(tx, {
        actorUserId: admin.id,
        action: "MEMBERSHIP_CREATE",
        entityType: "VenueMembership",
        entityId: membership.id,
        after: membership,
      });
    }
    const updated = await tx.venueClaim.update({
      where: { id },
      data: {
        status: decision,
        reviewNotes: notes,
        reviewedById: admin.id,
        reviewedAt: new Date(),
        ...(decision === "CANCELLED" ? { cancelledAt: new Date() } : {}),
      },
    });
    await writeAudit(tx, {
      actorUserId: admin.id,
      action: `CLAIM_${decision}`,
      entityType: "VenueClaim",
      entityId: id,
      before: claim,
      after: updated,
      metadata: { membershipId },
    });
  });
  revalidatePath("/admin/reivindicacoes");
  revalidatePath(`/admin/reivindicacoes/${id}`);
}

export async function createPartnerDraft(venueId: string, formData: FormData) {
  const { user } = await requireVenueMembership(venueId);
  try {
    const input = partnerDraftSchema.parse(draftInput(formData));
    const eventData = buildEventData({
      ...input,
      venueId,
      slug: "rascunho",
      status: "PENDING_REVIEW",
    });
    const db = getPrisma();
    const draft = await db.$transaction(async (tx) => {
      let source = await tx.agendaSource.findFirst({
        where: { venueId, type: "VENUE_MANUAL", status: "ACTIVE" },
      });
      source ??= await tx.agendaSource.create({
        data: {
          venueId,
          type: "VENUE_MANUAL",
          status: "ACTIVE",
          name: "Agenda enviada pelo estabelecimento",
          defaultConfidence: 0.8,
          createdById: user.id,
        },
      });
      const duplicate = await tx.event.findFirst({
        where: { deduplicationKey: eventData.deduplicationKey },
      });
      const created = await tx.importedEventDraft.create({
        data: {
          agendaSourceId: source.id,
          venueId,
          submittedById: user.id,
          title: eventData.title,
          normalizedTitle: eventData.normalizedTitle,
          description: eventData.description,
          startAt: eventData.startAt,
          endAt: eventData.endAt,
          lastEntryAt: eventData.lastEntryAt,
          hasOpenBar: eventData.hasOpenBar,
          openBarDescription: eventData.openBarDescription,
          openBarStartAt: eventData.openBarStartAt,
          openBarEndAt: eventData.openBarEndAt,
          timezone: eventData.timezone,
          priceMin: eventData.priceMin,
          priceMax: eventData.priceMax,
          isFree: eventData.isFree,
          externalUrl: eventData.externalUrl,
          sourceUrl: input.sourceUrl ?? null,
          partnerNotes: input.partnerNotes ?? null,
          confidence: 0.8,
          status: "PENDING_REVIEW",
          submittedAt: new Date(),
          deduplicationKey: eventData.deduplicationKey,
          duplicateEventId: duplicate?.id ?? null,
          tagData: toAuditJson(input.tags),
        },
      });
      await tx.draftReviewHistory.create({
        data: {
          draftId: created.id,
          actorUserId: user.id,
          action: "SUBMIT",
          toStatus: "PENDING_REVIEW",
        },
      });
      await writeAudit(tx, {
        actorUserId: user.id,
        action: "DRAFT_SUBMIT",
        entityType: "ImportedEventDraft",
        entityId: created.id,
        after: created,
      });
      return created;
    });
    redirect(
      withMessage(
        `/parceiro/rascunhos/${draft.id}`,
        "success",
        "Evento enviado para revisão",
      ),
    );
  } catch (e) {
    if ((e as { digest?: string }).digest) throw e;
    redirect(
      withMessage(
        `/parceiro/estabelecimentos/${venueId}/eventos/novo`,
        "error",
        e instanceof Error ? e.message : actionError(e),
      ),
    );
  }
}

export async function updatePartnerDraft(id: string, formData: FormData) {
  const db = getPrisma();
  const current = await db.importedEventDraft.findUnique({ where: { id } });
  if (!current?.venueId) throw new Error("Rascunho inválido");
  const { user } = await requireVenueMembership(current.venueId);
  assertDraftEditable(current.status);
  const input = partnerDraftSchema.parse(draftInput(formData));
  const data = buildEventData({
    ...input,
    venueId: current.venueId,
    slug: "rascunho",
    status: "PENDING_REVIEW",
  });
  await db.$transaction(async (tx) => {
    const duplicate = await tx.event.findFirst({
      where: {
        deduplicationKey: data.deduplicationKey,
        ...(current.duplicateEventId
          ? { NOT: { id: current.duplicateEventId } }
          : {}),
      },
    });
    const updated = await tx.importedEventDraft.update({
      where: { id },
      data: {
        title: data.title,
        normalizedTitle: data.normalizedTitle,
        description: data.description,
        startAt: data.startAt,
        endAt: data.endAt,
        lastEntryAt: data.lastEntryAt,
        hasOpenBar: data.hasOpenBar,
        openBarDescription: data.openBarDescription,
        openBarStartAt: data.openBarStartAt,
        openBarEndAt: data.openBarEndAt,
        timezone: data.timezone,
        priceMin: data.priceMin,
        priceMax: data.priceMax,
        isFree: data.isFree,
        externalUrl: data.externalUrl,
        sourceUrl: input.sourceUrl ?? null,
        partnerNotes: input.partnerNotes ?? null,
        deduplicationKey: data.deduplicationKey,
        duplicateEventId: duplicate?.id ?? null,
        tagData: toAuditJson(input.tags),
        validationIssues: toAuditJson([]),
        status: "PENDING_REVIEW",
        submittedAt: new Date(),
      },
    });
    await tx.draftReviewHistory.create({
      data: {
        draftId: id,
        actorUserId: user.id,
        action: "RESUBMIT",
        fromStatus: current.status,
        toStatus: "PENDING_REVIEW",
      },
    });
    await writeAudit(tx, {
      actorUserId: user.id,
      action: "DRAFT_RESUBMIT",
      entityType: "ImportedEventDraft",
      entityId: id,
      before: current,
      after: updated,
    });
  });
  redirect(
    withMessage(`/parceiro/rascunhos/${id}`, "success", "Rascunho reenviado"),
  );
}

export async function reviewDraft(
  id: string,
  decision: "NEEDS_CORRECTION" | "REJECTED",
  reason: string,
  fields: string[] = [],
) {
  const admin = await requireAdmin();
  if (!reason.trim()) throw new Error("Justificativa obrigatória");
  const db = getPrisma();
  await db.$transaction(async (tx) => {
    const draft = await tx.importedEventDraft.findUnique({ where: { id } });
    if (!draft) throw new Error("Rascunho não encontrado");
    assertDraftTransition(draft.status, decision);
    const updated = await tx.importedEventDraft.update({
      where: { id },
      data: {
        status: decision,
        reviewNotes: reason,
        validationIssues: toAuditJson(fields),
        reviewedById: admin.id,
        reviewedAt: new Date(),
      },
    });
    await tx.draftReviewHistory.create({
      data: {
        draftId: id,
        actorUserId: admin.id,
        action: decision,
        fromStatus: draft.status,
        toStatus: decision,
        reason,
        fields: toAuditJson(fields),
      },
    });
    await writeAudit(tx, {
      actorUserId: admin.id,
      action: `DRAFT_${decision}`,
      entityType: "ImportedEventDraft",
      entityId: id,
      before: draft,
      after: updated,
    });
  });
  revalidatePath(`/admin/revisao-eventos/${id}`);
}

export async function editDraftOperationalTimes(id: string, formData: FormData) {
  const admin = await requireAdmin();
  const db = getPrisma();
  const draft = await db.importedEventDraft.findUnique({ where: { id } });
  if (!draft?.venueId || !draft.startAt || draft.isFree === null)
    throw new Error("Rascunho incompleto");
  if (!["PENDING_REVIEW", "POSSIBLE_DUPLICATE"].includes(draft.status))
    throw new Error("Rascunho não pode ser editado");

  const timezone = text(formData, "timezone") || draft.timezone;
  const input = partnerDraftSchema.parse({
    title: draft.title,
    description: draft.description ?? undefined,
    startLocal: text(formData, "startLocal"),
    endLocal: optionalText(formData, "endLocal"),
    lastEntryLocal: optionalText(formData, "lastEntryLocal"),
    hasOpenBar: checked(formData, "hasOpenBar"),
    openBarDescription: optionalText(formData, "openBarDescription"),
    openBarStartLocal: optionalText(formData, "openBarStartLocal"),
    openBarEndLocal: optionalText(formData, "openBarEndLocal"),
    timezone,
    priceMin: draft.priceMin?.toNumber(),
    priceMax: draft.priceMax?.toNumber(),
    isFree: draft.isFree,
    externalUrl: draft.externalUrl ?? undefined,
    sourceUrl: draft.sourceUrl ?? undefined,
    partnerNotes: draft.partnerNotes ?? undefined,
    tags: [],
  });
  const data = buildEventData({
    ...input,
    venueId: draft.venueId,
    slug: "rascunho",
    status: "DRAFT",
  });
  const after = await db.importedEventDraft.update({
    where: { id },
    data: {
      startAt: data.startAt,
      endAt: data.endAt,
      lastEntryAt: data.lastEntryAt,
      hasOpenBar: data.hasOpenBar,
      openBarDescription: data.openBarDescription,
      openBarStartAt: data.openBarStartAt,
      openBarEndAt: data.openBarEndAt,
      timezone: data.timezone,
      deduplicationKey: data.deduplicationKey,
    },
  });
  await writeAudit(db, {
    actorUserId: admin.id,
    action: "DRAFT_OPERATIONAL_TIMES_EDIT",
    entityType: "ImportedEventDraft",
    entityId: id,
    before: draft,
    after,
  });
  revalidatePath(`/admin/revisao-eventos/${id}`);
}

export async function approveDraft(id: string, existingEventId?: string) {
  const admin = await requireAdmin();
  const db = getPrisma();
  await db.$transaction((tx) =>
    publishEditorialDraft(tx, {
      draftId: id,
      actorUserId: admin.id,
      ...(existingEventId ? { existingEventId } : {}),
    }),
  );
  revalidatePath("/admin/revisao-eventos");
}

export async function updateMembership(
  id: string,
  status: "ACTIVE" | "SUSPENDED" | "REVOKED",
  role: "EDITOR" | "MANAGER" | "OWNER",
  notes: string,
) {
  const admin = await requireAdmin();
  const db = getPrisma();
  const before = await db.venueMembership.findUnique({ where: { id } });
  if (!before) throw new Error("Vínculo não encontrado");
  if (before.status === status && before.role === role)
    throw new Error("Nenhuma alteração");
  const after = await db.venueMembership.update({
    where: { id },
    data: { status, role, notes },
  });
  await writeAudit(db, {
    actorUserId: admin.id,
    action: "MEMBERSHIP_UPDATE",
    entityType: "VenueMembership",
    entityId: id,
    before,
    after,
  });
  revalidatePath(`/admin/estabelecimentos/${before.venueId}/representantes`);
}

export async function addMembership(
  venueId: string,
  email: string,
  role: "EDITOR" | "MANAGER" | "OWNER",
  notes: string,
) {
  const admin = await requireAdmin();
  const db = getPrisma();
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw new Error("Usuário não encontrado");
  const existing = await db.venueMembership.findUnique({
    where: { venueId_userId: { venueId, userId: user.id } },
  });
  const membership = existing
    ? await db.venueMembership.update({
        where: { id: existing.id },
        data: { status: "ACTIVE", role, notes },
      })
    : await db.venueMembership.create({
        data: { venueId, userId: user.id, status: "ACTIVE", role, notes },
      });
  await writeAudit(db, {
    actorUserId: admin.id,
    action: existing ? "MEMBERSHIP_REACTIVATE" : "MEMBERSHIP_MANUAL_CREATE",
    entityType: "VenueMembership",
    entityId: membership.id,
    before: existing,
    after: membership,
  });
  revalidatePath(`/admin/estabelecimentos/${venueId}/representantes`);
}

export async function cancelDraft(id: string) {
  const db = getPrisma();
  const draft = await db.importedEventDraft.findUnique({ where: { id } });
  if (!draft?.venueId) throw new Error("Rascunho inválido");
  const { user } = await requireVenueMembership(draft.venueId, "MANAGER");
  if (!["DRAFT", "PENDING_REVIEW", "NEEDS_CORRECTION"].includes(draft.status))
    throw new Error("Submissão não pode ser cancelada");
  await db.$transaction(async (tx) => {
    const updated = await tx.importedEventDraft.update({
      where: { id },
      data: { status: "CANCELLED" },
    });
    await tx.draftReviewHistory.create({
      data: {
        draftId: id,
        actorUserId: user.id,
        action: "CANCEL",
        fromStatus: draft.status,
        toStatus: "CANCELLED",
      },
    });
    await writeAudit(tx, {
      actorUserId: user.id,
      action: "DRAFT_CANCEL",
      entityType: "ImportedEventDraft",
      entityId: id,
      before: draft,
      after: updated,
    });
  });
  revalidatePath(`/parceiro/rascunhos/${id}`);
}
