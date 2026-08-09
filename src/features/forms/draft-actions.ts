"use server";

import { getPrisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import { requireUser } from "@/lib/auth/require-user";
import { requireVenueMembership } from "@/features/partner/authorization";
import { draftExpiry, formDraftInputSchema, localDraftKey } from "./draft-domain";
import type {
  DraftSaveResult,
  DraftSnapshot,
  FormDraftTypeValue,
} from "./types";
import type { Prisma } from "@/generated/prisma/client";
import {
  brandDraftSchema,
  eventDraftSchema,
  sourceDraftSchema,
  venueDraftSchema,
} from "./form-schemas";

function validateDraftPayload(formType: FormDraftTypeValue, payload: unknown) {
  if (formType.startsWith("VENUE_")) return venueDraftSchema.safeParse(payload);
  if (formType.startsWith("BRAND_")) return brandDraftSchema.safeParse(payload);
  if (formType.startsWith("SOURCE_")) return sourceDraftSchema.safeParse(payload);
  return eventDraftSchema.safeParse(payload);
}

function snapshot(draft: {
  id: string;
  payload: unknown;
  version: number;
  updatedAt: Date;
  expiresAt: Date;
}): DraftSnapshot {
  return {
    id: draft.id,
    payload: draft.payload as Record<string, unknown>,
    version: draft.version,
    updatedAt: draft.updatedAt.toISOString(),
    expiresAt: draft.expiresAt.toISOString(),
  };
}

async function authorizeDraft(
  formType: FormDraftTypeValue,
  targetEntityId?: string | null,
) {
  if (!formType.startsWith("PARTNER_")) return requireAdmin();
  if (!targetEntityId) return requireUser();
  if (formType === "PARTNER_EVENT_CREATE")
    return (await requireVenueMembership(targetEntityId)).user;
  const editorialDraft = await getPrisma().importedEventDraft.findUnique({
    where: { id: targetEntityId },
    select: { venueId: true },
  });
  if (!editorialDraft?.venueId) throw new Error("Rascunho editorial inválido");
  return (await requireVenueMembership(editorialDraft.venueId)).user;
}

export async function saveFormDraft(input: unknown): Promise<DraftSaveResult> {
  const parsed = formDraftInputSchema.safeParse(input);
  if (!parsed.success)
    return {
      success: false,
      reason: "UNAVAILABLE",
      message: parsed.error.issues[0]?.message ?? "Rascunho inválido",
    };
  const data = parsed.data;
  const payload = validateDraftPayload(data.formType, data.payload);
  if (!payload.success)
    return {
      success: false,
      reason: "UNAVAILABLE",
      message: payload.error.issues[0]?.message ?? "Rascunho inválido",
    };
  const user = await authorizeDraft(data.formType, data.targetEntityId);
  const db = getPrisma();
  if (!data.draftId) {
    const created = await db.formDraft.create({
      data: {
        userId: user.id,
        formType: data.formType,
        targetEntityId: data.targetEntityId ?? null,
        payload: data.payload as Prisma.InputJsonValue,
        expiresAt: draftExpiry(),
      },
    });
    return { success: true, draft: snapshot(created) };
  }
  const updated = await db.formDraft.updateMany({
    where: {
      id: data.draftId,
      userId: user.id,
      status: "ACTIVE",
      version: data.version!,
    },
    data: {
      payload: data.payload as Prisma.InputJsonValue,
      version: { increment: 1 },
      expiresAt: draftExpiry(),
    },
  });
  const current = await db.formDraft.findFirst({
    where: { id: data.draftId, userId: user.id },
  });
  if (!current)
    return {
      success: false,
      reason: "UNAVAILABLE",
      message: "Rascunho não encontrado",
    };
  if (!updated.count)
    return { success: false, reason: "CONFLICT", serverDraft: snapshot(current) };
  return { success: true, draft: snapshot(current) };
}

export async function getRecoverableFormDraft(
  formType: FormDraftTypeValue,
  targetEntityId?: string | null,
): Promise<DraftSnapshot | null> {
  const user = await authorizeDraft(formType, targetEntityId);
  const draft = await getPrisma().formDraft.findFirst({
    where: {
      userId: user.id,
      formType,
      targetEntityId: targetEntityId ?? null,
      status: "ACTIVE",
      expiresAt: { gt: new Date() },
    },
    orderBy: { updatedAt: "desc" },
  });
  return draft ? snapshot(draft) : null;
}

export async function getFormDraftBootstrap(
  formType: FormDraftTypeValue,
  targetEntityId?: string | null,
) {
  const user = await authorizeDraft(formType, targetEntityId);
  const draft = await getPrisma().formDraft.findFirst({
    where: {
      userId: user.id,
      formType,
      targetEntityId: targetEntityId ?? null,
      status: "ACTIVE",
      expiresAt: { gt: new Date() },
    },
    orderBy: { updatedAt: "desc" },
  });
  return {
    storageKey: localDraftKey(user.id, formType, targetEntityId),
    draft: draft ? snapshot(draft) : null,
  };
}

export async function discardFormDraft(id: string) {
  const user = await requireUser();
  await getPrisma().formDraft.updateMany({
    where: { id, userId: user.id, status: "ACTIVE" },
    data: { status: "DISCARDED", discardedAt: new Date() },
  });
  return { success: true as const };
}

export async function consumeFormDraft(id: string | null | undefined) {
  if (!id) return;
  const user = await requireUser();
  await getPrisma().formDraft.updateMany({
    where: { id, userId: user.id, status: "ACTIVE" },
    data: { status: "CONSUMED", consumedAt: new Date() },
  });
}
