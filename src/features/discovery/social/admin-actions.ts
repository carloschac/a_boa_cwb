"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fromZonedTime } from "date-fns-tz";
import { z } from "zod";
import { getAnthropicConfig, isAnthropicConfigured } from "../ai/config";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getPrisma } from "@/lib/db/prisma";
import { AnthropicSocialCarouselProvider } from "./anthropic-provider";
import {
  deleteProcessedSocialImages,
  prepareSocialImage,
  storePreparedSocialImage,
  type ProcessedSocialImage,
} from "./image-processing";
import { createE2ESocialCarouselProvider } from "./e2e-provider";
import {
  analyzeSocialPostImport,
  assertDistinctSocialCarouselImages,
  createSocialDrafts,
  createSocialPostImport,
  discardSocialImportFiles,
  rejectSocialEvent,
} from "./service";
import { configuredSocialMediaStorage, sanitizeSocialStorageError } from "./storage";
import { selectSocialModel, socialAnalysisModeSchema, type SocialModelTier } from "./routing";
import { socialModelId } from "./model-config";
import { assertSocialDatabaseSafety } from "./safety";

export async function uploadSocialCarousel(formData: FormData) {
  const admin = await requireAdmin();
  await assertSocialDatabaseSafety({ client: getPrisma(), operation: "STORAGE_WRITE" });
  const files = formData
    .getAll("images")
    .filter((item): item is File => item instanceof File && item.size > 0);
  if (!files.length) throw new Error("Selecione ao menos uma imagem");
  if (files.length > 8) throw new Error("O limite é de oito imagens");
  const importId = randomUUID();
  const prepared = await Promise.all(files.map(async (file) => prepareSocialImage({
    buffer: Buffer.from(await file.arrayBuffer()),
    originalFileName: file.name,
    slideId: randomUUID(),
  })));
  assertDistinctSocialCarouselImages(prepared);
  const storage = configuredSocialMediaStorage();
  const images: ProcessedSocialImage[] = [];
  const postUrl = String(formData.get("postUrl") ?? "").trim();
  const profileHandle = String(formData.get("profileHandle") ?? "").trim();
  const caption = String(formData.get("caption") ?? "").trim() || null;
  const publishedDate = String(formData.get("publishedAt") ?? "").trim();
  const venueId = String(formData.get("venueId") ?? "").trim() || null;
  const analysisMode = socialAnalysisModeSchema.parse(String(formData.get("analysisMode") ?? "AUTO"));
  const expectedCountValue = String(formData.get("expectedEventCount") ?? "").trim();
  const expectedEventCount = expectedCountValue ? z.coerce.number().int().min(1).max(50).parse(expectedCountValue) : null;
  let created;
  try {
    for (const item of prepared) images.push(await storePreparedSocialImage({ prepared: item, importId, storage }));
    created = await createSocialPostImport({ client: getPrisma(), actorUserId: admin.id, importId, metadata: { postUrl, profileHandle, caption, publishedAt: publishedDate ? new Date(`${publishedDate}T12:00:00-03:00`) : null, venueId, timezone: "America/Sao_Paulo", analysisMode, expectedEventCount }, images });
    if (created.reused) await deleteProcessedSocialImages(images, storage);
  } catch (error) {
    try {
      await deleteProcessedSocialImages(images, storage);
    } catch (cleanupError) {
      throw new Error(`Upload falhou e a limpeza do storage também falhou: ${sanitizeSocialStorageError(cleanupError)}`);
    }
    throw error;
  }
  redirect(`/admin/coleta/social/${created.id}?success=Importa%C3%A7%C3%A3o%20enviada`);
}

export async function analyzeSocialCarousel(formData: FormData) {
  const admin = await requireAdmin();
  await assertSocialDatabaseSafety({ client: getPrisma(), operation: "EXTERNAL_AI" });
  const importId = String(formData.get("importId") ?? "");
  const force = formData.get("confirmation") === "CONFIRMAR";
  const modeOverride = socialAnalysisModeSchema.safeParse(String(formData.get("analysisMode") ?? ""));
  const decision = await socialRoutingDecision(importId, modeOverride.success ? modeOverride.data : null);
  const provider = process.env.E2E_TEST_MODE === "1"
    ? createE2ESocialCarouselProvider(decision.tier)
    : isAnthropicConfigured()
      ? createAnthropicProvider(decision.tier)
      : null;
  await analyzeSocialPostImport({
    client: getPrisma(),
    importId,
    actorUserId: admin.id,
    provider,
    force,
    routingDecision: decision,
  });
  revalidatePath(`/admin/coleta/social/${importId}`);
  redirect(`/admin/coleta/social/${importId}?success=An%C3%A1lise%20conclu%C3%ADda`);
}

export async function reprocessSocialCarouselWithSonnet(formData: FormData) {
  const admin = await requireAdmin();
  await assertSocialDatabaseSafety({ client: getPrisma(), operation: "EXTERNAL_AI" });
  const importId = z.string().min(1).parse(String(formData.get("importId") ?? ""));
  if (formData.get("confirmation") !== "SONNET") throw new Error("Confirmação explícita do reprocessamento Sonnet é obrigatória");
  const running = await getPrisma().socialExtractionRun.findFirst({ where: { socialPostImportId: importId, status: "RUNNING" }, select: { id: true } });
  if (running) throw new Error("Já existe uma análise em andamento para esta importação");
  const decision = selectSocialModel({ mode: "MULTI_EVENT_SCHEDULE", texts: [], expectedEventCount: 2 });
  const provider = process.env.E2E_TEST_MODE === "1"
    ? createE2ESocialCarouselProvider("SONNET")
    : isAnthropicConfigured()
      ? createAnthropicProvider("SONNET")
      : null;
  await analyzeSocialPostImport({ client: getPrisma(), importId, actorUserId: admin.id, provider, force: true, routingDecision: { ...decision, reason: "Reprocessamento Sonnet solicitado explicitamente pelo administrador" } });
  await getPrisma().auditLog.create({ data: { actorUserId: admin.id, action: "SOCIAL_POST_IMPORT_REPROCESS_SONNET", entityType: "SocialPostImport", entityId: importId, metadata: { explicitConfirmation: true, automaticPublication: false } } });
  revalidatePath(`/admin/coleta/social/${importId}`);
  redirect(`/admin/coleta/social/${importId}?success=Reprocessamento%20Sonnet%20conclu%C3%ADdo`);
}

function createAnthropicProvider(tier: SocialModelTier) {
  const config = getAnthropicConfig();
  return new AnthropicSocialCarouselProvider({ config: { ...config, model: socialModelId(tier) }, maxAttempts: 1 });
}

async function socialRoutingDecision(importId: string, modeOverride: z.infer<typeof socialAnalysisModeSchema> | null) {
  const item = await getPrisma().socialPostImport.findUniqueOrThrow({
    where: { id: importId },
    include: { slides: { orderBy: { position: "asc" } } },
  });
  const summary = item.analysisSummary && typeof item.analysisSummary === "object" && !Array.isArray(item.analysisSummary)
    ? item.analysisSummary as Record<string, unknown>
    : {};
  const storedMode = socialAnalysisModeSchema.safeParse(summary.analysisMode);
  const expectedEventCount = typeof summary.expectedEventCount === "number" ? summary.expectedEventCount : null;
  return selectSocialModel({
    mode: modeOverride ?? (storedMode.success ? storedMode.data : "AUTO"),
    texts: [item.caption, ...item.slides.map((slide) => slide.rawText)],
    expectedEventCount,
  });
}

export async function createSocialImportDrafts(formData: FormData) {
  const admin = await requireAdmin();
  const importId = String(formData.get("importId") ?? "");
  const result = await createSocialDrafts({
    client: getPrisma(),
    importId,
    actorUserId: admin.id,
  });
  revalidatePath(`/admin/coleta/social/${importId}`);
  redirect(
    `/admin/coleta/social/${importId}?success=${encodeURIComponent(`${result.created} rascunho(s) criado(s); nenhuma publicação`)}`,
  );
}

export async function rejectSocialImportEvent(formData: FormData) {
  const admin = await requireAdmin();
  const importId = String(formData.get("importId") ?? "");
  await rejectSocialEvent({
    client: getPrisma(),
    socialPostEventId: String(formData.get("socialPostEventId") ?? ""),
    actorUserId: admin.id,
  });
  revalidatePath(`/admin/coleta/social/${importId}`);
}

export async function discardSocialImport(formData: FormData) {
  const admin = await requireAdmin();
  const importId = String(formData.get("importId") ?? "");
  await discardSocialImportFiles({
    client: getPrisma(),
    importId,
    actorUserId: admin.id,
  });
  redirect("/admin/coleta/social?success=Importa%C3%A7%C3%A3o%20descartada");
}

export async function editSocialCandidate(formData: FormData) {
  const admin = await requireAdmin();
  await assertSocialDatabaseSafety({ client: getPrisma(), operation: "WRITE" });
  const parsed = z.object({
    importId: z.string().min(1),
    candidateId: z.string().min(1),
    title: z.string().trim().min(1).max(240),
    venueId: z.string().optional(),
    startAt: z.string().optional(),
    endAt: z.string().optional(),
    lastEntryAt: z.string().optional(),
    coverSlideId: z.string().optional(),
  }).parse(Object.fromEntries(formData));
  const toUtc = (value?: string) => value ? fromZonedTime(value, "America/Sao_Paulo") : null;
  const db = getPrisma();
  const before = await db.eventCandidate.findUniqueOrThrow({ where: { id: parsed.candidateId } });
  await db.$transaction(async (tx) => {
    await tx.eventCandidate.update({
      where: { id: parsed.candidateId },
      data: { title: parsed.title, normalizedTitle: parsed.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim(), venueId: parsed.venueId || null, venueCandidateId: parsed.venueId ? null : before.venueCandidateId, startAt: toUtc(parsed.startAt), endAt: toUtc(parsed.endAt), lastEntryAt: toUtc(parsed.lastEntryAt), fullyVerified: false, status: "READY_FOR_REVIEW" },
    });
    if (parsed.coverSlideId) {
      const slide = await tx.socialPostSlide.findFirstOrThrow({ where: { id: parsed.coverSlideId, socialPostImportId: parsed.importId } });
      await tx.mediaCandidate.updateMany({ where: { candidateId: parsed.candidateId, type: "EVENT_COVER" }, data: { socialPostSlideId: slide.id, url: `social-evidence://${parsed.importId}/${slide.position}`, contentHash: slide.contentHash, width: slide.width, height: slide.height, status: "NEEDS_REVIEW", rightsStatus: "RIGHTS_UNVERIFIED" } });
    }
    await tx.auditLog.create({ data: { actorUserId: admin.id, action: "SOCIAL_CANDIDATE_EDIT", entityType: "EventCandidate", entityId: parsed.candidateId, beforeData: JSON.parse(JSON.stringify(before)), metadata: { automaticPublication: false } } });
  });
  revalidatePath(`/admin/coleta/social/${parsed.importId}`);
}
