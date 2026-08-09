"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getPrisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import { requireVenueMembership } from "@/features/partner/authorization";
import { writeAudit } from "@/features/audit/audit";
import { buildVenueData } from "@/features/catalog/venue-data";
import { buildEventData } from "@/features/events/event-domain";
import { setPrimaryEventSource } from "@/features/events/event-source-service";
import {
  brandCompletionSchema,
  eventSubmissionSchema,
  partnerEventSubmissionSchema,
  selectedTags,
  sourceCompletionSchema,
  venueCompletionSchema,
  type BrandFormValues,
  type EventFormValues,
  type PartnerEventFormValues,
  type SourceFormValues,
  type VenueFormValues,
} from "./form-schemas";
import type { FormActionResult } from "./types";
import type { CompletedForm } from "@/components/forms/persistent-form";

function failure(error: unknown, values: Record<string, unknown>): FormActionResult<CompletedForm> {
  if (error instanceof z.ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    const formErrors: string[] = [];
    for (const issue of error.issues) {
      const field = issue.path.join(".");
      if (!field) formErrors.push(issue.message);
      else (fieldErrors[field] ??= []).push(issue.message);
    }
    return { success: false, fieldErrors, formErrors, submittedValues: values };
  }
  console.error(JSON.stringify({
    level: "error",
    type: "FORM_COMPLETION_FAILED",
    errorName: error instanceof Error ? error.name : "UnknownError",
    errorCode: typeof error === "object" && error && "code" in error ? String(error.code) : undefined,
  }));
  const message = error instanceof Error && /unique constraint/i.test(error.message)
    ? "Este slug já está em uso. Escolha outro."
    : "Não foi possível concluir. Seus valores foram preservados; revise os campos ou tente novamente.";
  return { success: false, fieldErrors: {}, formErrors: [message], submittedValues: values };
}

const number = (value: string) => value ? Number(value.replace(",", ".")) : undefined;
const text = (value: string | undefined) => value?.trim() || undefined;

export async function completeVenueForm(id: string | null, values: VenueFormValues): Promise<FormActionResult<CompletedForm>> {
  const actor = await requireAdmin();
  try {
    const parsed = venueCompletionSchema.parse(values);
    const built = buildVenueData({
      name: parsed.name, slug: parsed.slug, description: text(parsed.description), cityId: parsed.cityId,
      neighborhoodId: parsed.neighborhoodId, categoryId: text(parsed.categoryId), brandId: text(parsed.brandId),
      branchName: text(parsed.branchName), addressLine: parsed.addressLine, postalCode: text(parsed.postalCode),
      externalUrl: text(parsed.externalUrl), latitude: number(parsed.latitude), longitude: number(parsed.longitude),
      priceLevel: number(parsed.priceLevel), status: parsed.status, tags: selectedTags(parsed.tags),
    });
    const { tags, ...data } = built;
    await getPrisma().$transaction(async (tx) => {
      const before = id ? await tx.venue.findUniqueOrThrow({ where: { id }, include: { tags: true } }) : undefined;
      const after = id
        ? await tx.venue.update({ where: { id }, data: { ...data, tags: { deleteMany: {}, create: tags } }, include: { tags: true } })
        : await tx.venue.create({ data: { ...data, tags: { create: tags } }, include: { tags: true } });
      await writeAudit(tx, { actorUserId: actor.id, action: after.status === "PUBLISHED" && before?.status !== "PUBLISHED" ? "PUBLISH" : id ? "UPDATE" : "CREATE", entityType: "Venue", entityId: after.id, before, after });
    });
    revalidatePath("/estabelecimentos");
    revalidatePath("/admin/estabelecimentos");
    return { success: true, data: { redirectTo: "/admin/estabelecimentos" } };
  } catch (error) { return failure(error, values); }
}

export async function completeBrandForm(id: string | null, values: BrandFormValues): Promise<FormActionResult<CompletedForm>> {
  const actor = await requireAdmin();
  try {
    const parsed = brandCompletionSchema.parse(values);
    const data = { name: parsed.name, slug: parsed.slug, description: text(parsed.description) ?? null, websiteUrl: text(parsed.websiteUrl) ?? null, status: parsed.status };
    await getPrisma().$transaction(async (tx) => {
      const before = id ? await tx.venueBrand.findUniqueOrThrow({ where: { id } }) : undefined;
      const after = id ? await tx.venueBrand.update({ where: { id }, data }) : await tx.venueBrand.create({ data });
      await writeAudit(tx, { actorUserId: actor.id, action: id ? "UPDATE" : "CREATE", entityType: "VenueBrand", entityId: after.id, before, after });
    });
    revalidatePath("/admin/marcas");
    return { success: true, data: { redirectTo: "/admin/marcas" } };
  } catch (error) { return failure(error, values); }
}

export async function completeSourceForm(id: string | null, values: SourceFormValues): Promise<FormActionResult<CompletedForm>> {
  const actor = await requireAdmin();
  try {
    const parsed = sourceCompletionSchema.parse(values);
    const data = { venueId: text(parsed.venueId) ?? null, name: parsed.name, type: parsed.type, sourceUrl: text(parsed.sourceUrl) ?? null, defaultConfidence: Number(parsed.defaultConfidence), lastVerifiedAt: parsed.lastVerifiedAt ? new Date(parsed.lastVerifiedAt) : null, status: parsed.status };
    await getPrisma().$transaction(async (tx) => {
      const before = id ? await tx.agendaSource.findUniqueOrThrow({ where: { id } }) : undefined;
      const after = id ? await tx.agendaSource.update({ where: { id }, data }) : await tx.agendaSource.create({ data: { ...data, createdById: actor.id } });
      await writeAudit(tx, { actorUserId: actor.id, action: id ? "UPDATE" : "CREATE", entityType: "AgendaSource", entityId: after.id, before, after });
    });
    revalidatePath("/admin/fontes");
    return { success: true, data: { redirectTo: "/admin/fontes" } };
  } catch (error) { return failure(error, values); }
}

export async function completeEventForm(id: string | null, values: EventFormValues): Promise<FormActionResult<CompletedForm>> {
  const actor = await requireAdmin();
  try {
    const parsed = eventSubmissionSchema.parse(values);
    const built = buildEventData({
      venueId: parsed.venueId, title: parsed.title, slug: parsed.slug, description: text(parsed.description),
      startLocal: parsed.startLocal, lastEntryLocal: text(parsed.lastEntryLocal), endLocal: text(parsed.endLocal),
      hasOpenBar: parsed.hasOpenBar, openBarDescription: parsed.hasOpenBar ? text(parsed.openBarDescription) : undefined,
      openBarStartLocal: parsed.hasOpenBar ? text(parsed.openBarStartLocal) : undefined, openBarEndLocal: parsed.hasOpenBar ? text(parsed.openBarEndLocal) : undefined,
      timezone: parsed.timezone, priceMin: parsed.isFree ? undefined : number(parsed.priceMin), priceMax: parsed.isFree ? undefined : number(parsed.priceMax),
      isFree: parsed.isFree, externalUrl: text(parsed.externalUrl), status: parsed.status, tags: selectedTags(parsed.tags), primarySourceId: text(parsed.primarySourceId),
    });
    const { tags, primarySourceId, ...data } = built;
    let duplicate = false;
    await getPrisma().$transaction(async (tx) => {
      duplicate = Boolean(await tx.event.findFirst({ where: { deduplicationKey: data.deduplicationKey, ...(id ? { id: { not: id } } : {}) }, select: { id: true } }));
      const before = id ? await tx.event.findUniqueOrThrow({ where: { id }, include: { tags: true, sources: true } }) : undefined;
      const after = id
        ? await tx.event.update({ where: { id }, data: { ...data, approvedById: data.status === "PUBLISHED" ? actor.id : null, tags: { deleteMany: {}, create: tags } }, include: { tags: true } })
        : await tx.event.create({ data: { ...data, createdById: actor.id, approvedById: data.status === "PUBLISHED" ? actor.id : null, tags: { create: tags } }, include: { tags: true } });
      if (primarySourceId) await setPrimaryEventSource(tx, { eventId: after.id, venueId: after.venueId, agendaSourceId: primarySourceId });
      await writeAudit(tx, { actorUserId: actor.id, action: after.status === "PUBLISHED" && before?.status !== "PUBLISHED" ? "PUBLISH" : after.status === "CANCELLED" && before?.status !== "CANCELLED" ? "CANCEL" : id ? "UPDATE" : "CREATE", entityType: "Event", entityId: after.id, before, after, metadata: { duplicateWarning: duplicate, primarySourceId } });
    });
    revalidatePath("/eventos"); revalidatePath("/admin/eventos");
    return { success: true, data: { redirectTo: duplicate ? "/admin/eventos?warning=Possível+duplicidade+encontrada" : "/admin/eventos" } };
  } catch (error) { return failure(error, values); }
}

async function partnerData(values: PartnerEventFormValues, venueId: string) {
  const parsed = partnerEventSubmissionSchema.parse(values);
  const data = buildEventData({
    venueId, title: parsed.title, slug: "rascunho", description: text(parsed.description), startLocal: parsed.startLocal,
    lastEntryLocal: text(parsed.lastEntryLocal), endLocal: text(parsed.endLocal), hasOpenBar: parsed.hasOpenBar,
    openBarDescription: parsed.hasOpenBar ? text(parsed.openBarDescription) : undefined, openBarStartLocal: parsed.hasOpenBar ? text(parsed.openBarStartLocal) : undefined,
    openBarEndLocal: parsed.hasOpenBar ? text(parsed.openBarEndLocal) : undefined, timezone: parsed.timezone,
    priceMin: parsed.isFree ? undefined : number(parsed.priceMin), priceMax: parsed.isFree ? undefined : number(parsed.priceMax), isFree: parsed.isFree,
    externalUrl: text(parsed.externalUrl), status: "PENDING_REVIEW", tags: selectedTags(parsed.tags),
  });
  return { parsed, data };
}

export async function completePartnerEventForm(venueId: string, editorialDraftId: string | null, values: PartnerEventFormValues): Promise<FormActionResult<CompletedForm>> {
  const { user } = await requireVenueMembership(venueId);
  try {
    const { parsed, data } = await partnerData(values, venueId);
    const db = getPrisma();
    const result = await db.$transaction(async (tx) => {
      let source = await tx.agendaSource.findFirst({ where: { venueId, type: "VENUE_MANUAL", status: "ACTIVE" } });
      source ??= await tx.agendaSource.create({ data: { venueId, type: "VENUE_MANUAL", status: "ACTIVE", name: "Agenda enviada pelo estabelecimento", defaultConfidence: 0.8, createdById: user.id } });
      const duplicate = await tx.event.findFirst({ where: { deduplicationKey: data.deduplicationKey } });
      const common = { title: data.title, normalizedTitle: data.normalizedTitle, description: data.description, startAt: data.startAt, endAt: data.endAt, lastEntryAt: data.lastEntryAt, hasOpenBar: data.hasOpenBar, openBarDescription: data.openBarDescription, openBarStartAt: data.openBarStartAt, openBarEndAt: data.openBarEndAt, timezone: data.timezone, priceMin: data.priceMin, priceMax: data.priceMax, isFree: data.isFree, externalUrl: data.externalUrl, sourceUrl: text(parsed.sourceUrl) ?? null, partnerNotes: text(parsed.partnerNotes) ?? null, deduplicationKey: data.deduplicationKey, duplicateEventId: duplicate?.id ?? null, tagData: selectedTags(parsed.tags), validationIssues: [], status: "PENDING_REVIEW" as const, submittedAt: new Date() };
      if (editorialDraftId) {
        const before = await tx.importedEventDraft.findUniqueOrThrow({ where: { id: editorialDraftId } });
        if (before.venueId !== venueId || !["DRAFT", "NEEDS_CORRECTION"].includes(before.status)) throw new Error("Este rascunho não pode ser reenviado");
        const updated = await tx.importedEventDraft.update({ where: { id: editorialDraftId }, data: common });
        await tx.draftReviewHistory.create({ data: { draftId: editorialDraftId, actorUserId: user.id, action: "RESUBMIT", fromStatus: before.status, toStatus: "PENDING_REVIEW" } });
        await writeAudit(tx, { actorUserId: user.id, action: "DRAFT_RESUBMIT", entityType: "ImportedEventDraft", entityId: editorialDraftId, before, after: updated });
        return editorialDraftId;
      }
      const created = await tx.importedEventDraft.create({ data: { ...common, agendaSourceId: source.id, venueId, submittedById: user.id, confidence: 0.8 } });
      await tx.draftReviewHistory.create({ data: { draftId: created.id, actorUserId: user.id, action: "SUBMIT", toStatus: "PENDING_REVIEW" } });
      await writeAudit(tx, { actorUserId: user.id, action: "DRAFT_SUBMIT", entityType: "ImportedEventDraft", entityId: created.id, after: created });
      return created.id;
    });
    revalidatePath("/parceiro/rascunhos");
    return { success: true, data: { redirectTo: `/parceiro/rascunhos/${result}?success=Evento+enviado+para+revisão` } };
  } catch (error) { return failure(error, values); }
}

export async function completeAdminReviewEventForm(editorialDraftId: string, values: PartnerEventFormValues): Promise<FormActionResult<CompletedForm>> {
  const admin = await requireAdmin();
  try {
    const db = getPrisma();
    const current = await db.importedEventDraft.findUnique({ where: { id: editorialDraftId } });
    if (!current?.venueId || !["PENDING_REVIEW", "POSSIBLE_DUPLICATE"].includes(current.status)) throw new Error("Este rascunho não pode ser ajustado");
    const { parsed, data } = await partnerData(values, current.venueId);
    const after = await db.importedEventDraft.update({
      where: { id: editorialDraftId },
      data: {
        title: data.title, normalizedTitle: data.normalizedTitle, description: data.description,
        startAt: data.startAt, endAt: data.endAt, lastEntryAt: data.lastEntryAt,
        hasOpenBar: data.hasOpenBar, openBarDescription: data.openBarDescription,
        openBarStartAt: data.openBarStartAt, openBarEndAt: data.openBarEndAt,
        timezone: data.timezone, priceMin: data.priceMin, priceMax: data.priceMax,
        isFree: data.isFree, externalUrl: data.externalUrl,
        sourceUrl: text(parsed.sourceUrl) ?? null, partnerNotes: text(parsed.partnerNotes) ?? null,
        deduplicationKey: data.deduplicationKey, tagData: selectedTags(parsed.tags),
      },
    });
    await writeAudit(db, { actorUserId: admin.id, action: "DRAFT_ADMIN_EDIT", entityType: "ImportedEventDraft", entityId: editorialDraftId, before: current, after });
    revalidatePath(`/admin/revisao-eventos/${editorialDraftId}`);
    return { success: true, data: { redirectTo: `/admin/revisao-eventos/${editorialDraftId}?success=Ajustes+salvos` } };
  } catch (error) { return failure(error, values); }
}
