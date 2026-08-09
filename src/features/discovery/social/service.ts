import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";
import {
  SOCIAL_CAROUSEL_EXTRACTION_PROMPT_VERSION,
} from "../ai/prompts/social-carousel-extraction-v1";
import {
  SocialStructuredOutputError,
  socialExtractionInputHash,
  socialExtractionPromptHash,
} from "./anthropic-provider";
import {
  socialCarouselExtractionResultSchema,
  type SocialCarouselExtractionInput,
  type SocialCarouselExtractionProvider,
  type SocialExtractedEvent,
} from "./contracts";
import {
  normalizeSocialTimes,
  reconcileSocialExtraction,
  socialEventFingerprint,
} from "./domain";
import {
  hashSocialCarousel,
  socialImageAsBase64,
  type ProcessedSocialImage,
} from "./image-processing";
import {
  sanitizeSocialStorageError,
  socialMediaStorageForProvider,
  type StoredSocialMediaAsset,
} from "./storage";
import { extractSocialTextSignals } from "./local-text";
import type { SocialRoutingDecision } from "./routing";
import { socialAnalysisModeSchema } from "./routing";
import { assessSocialReview, validateSocialExtractionEditorial } from "./editorial-validation";
import { socialCarouselApiResultSchema, SOCIAL_CAROUSEL_API_CONTRACT_VERSION } from "./api-contract";
import { sanitizeAuditValue } from "./audit-report";
import { assertSocialDatabaseSafety } from "./safety";

export { assertSocialTestDatabase } from "./safety";

const createImportSchema = z.object({
  postUrl: z.url().refine((value) => new URL(value).protocol === "https:", {
    message: "Use uma URL pública HTTPS",
  }).refine((value) => {
    const host = new URL(value).hostname.toLowerCase();
    return host === "instagram.com" || host.endsWith(".instagram.com");
  }, { message: "Nesta V1, informe uma URL pública do Instagram" }),
  profileHandle: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^@?[\w.]+$/, "Perfil inválido"),
  caption: z.string().max(20_000).nullable(),
  publishedAt: z.date().nullable(),
  venueId: z.string().min(1).nullable(),
  timezone: z.string().default("America/Sao_Paulo"),
  analysisMode: socialAnalysisModeSchema.default("AUTO"),
  expectedEventCount: z.number().int().min(1).max(50).nullable().default(null),
});

export async function createSocialPostImport(input: {
  client: PrismaClient;
  actorUserId: string;
  importId?: string;
  metadata: z.input<typeof createImportSchema>;
  images: ProcessedSocialImage[];
  environment?: Record<string, string | undefined>;
}) {
  await assertSocialDatabaseSafety({ client: input.client, operation: "WRITE", environment: input.environment });
  const metadata = createImportSchema.parse(input.metadata);
  if (input.images.length < 1 || input.images.length > 8) {
    throw new Error("Envie entre uma e oito imagens");
  }
  assertDistinctSocialCarouselImages(input.images);
  const profileHandle = metadata.profileHandle.startsWith("@")
    ? metadata.profileHandle
    : `@${metadata.profileHandle}`;
  const contentHash = hashSocialCarousel({
    postUrl: metadata.postUrl,
    profileHandle,
    caption: metadata.caption,
    publishedAt: metadata.publishedAt?.toISOString() ?? null,
    imageHashes: input.images.map((image) => image.contentHash),
    promptVersion: SOCIAL_CAROUSEL_EXTRACTION_PROMPT_VERSION,
  });
  const inputHash = createHash("sha256").update(`${contentHash}|${metadata.analysisMode}|${metadata.expectedEventCount ?? "unknown"}`).digest("hex");
  const existing = await input.client.socialPostImport.findUnique({
    where: { postUrl_inputHash: { postUrl: metadata.postUrl, inputHash } },
  });
  if (existing) return { ...existing, reused: true as const };

  return input.client.$transaction(async (tx) => {
    let source = await tx.agendaSource.findFirst({
      where: {
        type: "SOCIAL_OFFICIAL_MANUAL_IMPORT",
        sourceUrl: metadata.postUrl,
        venueId: metadata.venueId,
      },
    });
    source ??= await tx.agendaSource.create({
      data: {
          name: `Importação manual ${profileHandle}`,
        type: "SOCIAL_OFFICIAL_MANUAL_IMPORT",
        status: "ACTIVE",
        sourceUrl: metadata.postUrl,
        venueId: metadata.venueId,
        createdById: input.actorUserId,
        trustLevel: "SOCIAL_OFFICIAL",
        defaultConfidence: 0.85,
        allowAutoPublish: false,
        crawlFrequency: "MANUAL",
          notes: "Imagens fornecidas manualmente; nenhuma captura automática da rede social.",
      },
    });
    const crawlRun = await tx.crawlRun.create({
      data: {
        venueId: metadata.venueId,
        agendaSourceId: source.id,
        triggeredById: input.actorUserId,
        status: "PENDING",
        dryRun: false,
        searchEnabled: false,
      },
    });
    await tx.discoveredUrl.create({
      data: {
        crawlRunId: crawlRun.id,
        venueId: metadata.venueId,
        agendaSourceId: source.id,
        url: metadata.postUrl,
        canonicalUrl: metadata.postUrl,
        discoveryMethod: "SOCIAL_MANUAL_UPLOAD",
        status: "SKIPPED",
        metadata: { profileHandle, fetchedAutomatically: false },
      },
    });
    const created = await tx.socialPostImport.create({
      data: {
        ...(input.importId ? { id: input.importId } : {}),
        createdById: input.actorUserId,
        agendaSourceId: source.id,
        crawlRunId: crawlRun.id,
        venueId: metadata.venueId,
        postUrl: metadata.postUrl,
        profileHandle,
        caption: metadata.caption,
        publishedAt: metadata.publishedAt,
        timezone: metadata.timezone,
        inputHash,
        promptVersion: SOCIAL_CAROUSEL_EXTRACTION_PROMPT_VERSION,
        analysisSummary: {
          analysisMode: metadata.analysisMode,
          expectedEventCount: metadata.expectedEventCount,
          reviewStatus: "READY_FOR_REVIEW",
        },
        slides: {
          create: input.images.map((image, index) => ({
            id: image.slideId,
            position: index,
            originalFileName: image.originalFileName,
            originalStoragePath: image.originalStoragePath,
            analysisStoragePath: image.analysisStoragePath,
            contentHash: image.contentHash,
            mimeType: image.mimeType,
            width: image.width,
            height: image.height,
            fileSize: image.fileSize,
            mediaAssets: {
              create: image.assets.map((asset) => ({
                variant: asset.variant,
                provider: asset.provider,
                storageKey: asset.storageKey,
                publicId: asset.publicId,
                assetId: asset.assetId,
                resourceType: asset.resourceType,
                deliveryType: asset.deliveryType,
                format: asset.format,
                mimeType: asset.mimeType,
                width: asset.width,
                height: asset.height,
                fileSize: asset.fileSize,
              })),
            },
          })),
        },
      },
    });
    await tx.auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        action: "SOCIAL_POST_IMPORT_CREATE",
        entityType: "SocialPostImport",
        entityId: created.id,
        metadata: { slideCount: input.images.length, profileHandle },
      },
    });
    return { ...created, reused: false as const };
  });
}

export function assertDistinctSocialCarouselImages(
  images: Array<Pick<ProcessedSocialImage, "contentHash" | "originalFileName">>,
) {
  if (new Set(images.map((image) => image.contentHash)).size !== images.length) {
    throw new Error("O carrossel contém imagens duplicadas");
  }
}

export async function analyzeSocialPostImport(input: {
  client: PrismaClient;
  importId: string;
  actorUserId: string;
  provider: SocialCarouselExtractionProvider | null;
  force?: boolean;
  routingDecision?: SocialRoutingDecision;
  environment?: Record<string, string | undefined>;
}) {
  await assertSocialDatabaseSafety({ client: input.client, operation: "EXTERNAL_AI", environment: input.environment });
  const socialImport = await input.client.socialPostImport.findUniqueOrThrow({
    where: { id: input.importId },
    include: {
      slides: { include: { mediaAssets: { where: { deletedAt: null } } }, orderBy: { position: "asc" } },
      venue: true,
    },
  });
  if (!input.provider) {
    await input.client.socialPostImport.update({
      where: { id: socialImport.id },
      data: {
        status: "PARTIAL",
        warningMessage: "Provedor multimodal indisponível; arquivos preservados para revisão.",
      },
    });
    return { cached: false, unavailable: true, result: null };
  }
  const extractionInput: SocialCarouselExtractionInput = {
    postUrl: socialImport.postUrl,
    profileHandle: socialImport.profileHandle,
    caption: socialImport.caption,
    publishedAt: socialImport.publishedAt?.toISOString() ?? null,
    timezone: socialImport.timezone,
    venueName: socialImport.venue?.name ?? null,
    images: await Promise.all(
      socialImport.slides.map(async (slide) => {
        const persisted = slide.mediaAssets.find((asset) => asset.variant === "ANALYSIS");
        const asset: StoredSocialMediaAsset = persisted
          ? storedAsset(persisted)
          : legacyLocalAsset(slide.analysisStoragePath, "image/jpeg", slide.width, slide.height);
        const storage = socialMediaStorageForProvider(asset.provider, input.environment ?? process.env);
        return {
          index: slide.position,
          mimeType: "image/jpeg" as const,
          base64: await socialImageAsBase64(asset, storage),
          contentHash: slide.contentHash,
          width: slide.width,
          height: slide.height,
          localText: slide.rawText,
        };
      }),
    ),
  };
  const inputHash = socialExtractionInputHash(extractionInput);
  const cached = await input.client.socialExtractionRun.findFirst({
    where: {
      socialPostImportId: socialImport.id,
      inputHash,
      promptVersion: SOCIAL_CAROUSEL_EXTRACTION_PROMPT_VERSION,
      status: "PASSED",
    },
    orderBy: { createdAt: "desc" },
  });
  if (cached?.result && !input.force) {
    const stored = cached.result as Record<string, unknown>;
    const editorialResult = stored && typeof stored === "object" && "editorialResult" in stored
      ? stored.editorialResult
      : cached.result;
    return {
      cached: true,
      unavailable: false,
      result: socialCarouselExtractionResultSchema.parse(editorialResult),
    };
  }
  if (cached && input.force !== true) {
    throw new Error("Confirmação explícita necessária para repetir a mesma análise");
  }
  const run = await input.client.socialExtractionRun.create({
    data: {
      socialPostImportId: socialImport.id,
      provider: input.provider.name,
      model: input.provider.name === "MOCK" ? "mock" : process.env.ANTHROPIC_MODEL ?? "configured",
      effort: input.provider.name === "MOCK" ? "none" : process.env.ANTHROPIC_EFFORT ?? "medium",
      promptVersion: SOCIAL_CAROUSEL_EXTRACTION_PROMPT_VERSION,
      promptHash: socialExtractionPromptHash(),
      inputHash,
      status: "RUNNING",
      startedAt: new Date(),
    },
  });
  await input.client.socialPostImport.update({
    where: { id: socialImport.id },
    data: { status: "PROCESSING", errorMessage: null },
  });
  try {
    const response = await input.provider.extract(extractionInput);
    const normalizedAndReconciled = reconcileSocialExtraction(response.result, {
      publishedAt: extractionInput.publishedAt,
      timezone: extractionInput.timezone,
    });
    const validation = validateSocialExtractionEditorial(normalizedAndReconciled);
    const reconciled = validation.result;
    const modelTier = input.routingDecision?.tier ?? (response.model.toLocaleLowerCase("en-US").includes("haiku") ? "HAIKU" : "SONNET");
    const review = assessSocialReview({ result: reconciled, warnings: validation.warnings, modelTier });
    await persistSocialExtraction({
      client: input.client,
      socialImport,
      result: reconciled,
      actorUserId: input.actorUserId,
    });
    await input.client.socialExtractionRun.update({
      where: { id: run.id },
      data: {
        model: response.model,
        effort: response.effort,
        status: "PASSED",
        completedAt: new Date(),
        durationMs: response.usage.durationMs,
        inputTokens: response.usage.inputTokens,
        outputTokens: response.usage.outputTokens,
        cacheReadTokens: response.usage.cacheReadTokens,
        cacheCreationTokens: response.usage.cacheCreationTokens,
        estimatedCostUsd: response.usage.estimatedCostUsd,
        stopReason: response.usage.stopReason,
        requestId: sanitizeProviderRequestId(response.usage.requestId),
        result: {
          compactResponse: response.compactResult
            ? sanitizeAuditValue(socialCarouselApiResultSchema.parse(response.compactResult))
            : null,
          editorialResult: reconciled,
          artifactMetadata: {
            model: response.model,
            requestId: sanitizeProviderRequestId(response.usage.requestId),
            completedAt: new Date().toISOString(),
            durationMs: response.usage.durationMs,
            tokens: {
              input: response.usage.inputTokens,
              output: response.usage.outputTokens,
              cacheRead: response.usage.cacheReadTokens,
              cacheCreation: response.usage.cacheCreationTokens,
            },
            estimatedCostUsd: response.usage.estimatedCostUsd,
            stopReason: response.usage.stopReason,
            codeVersion: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? process.env.SOURCE_VERSION ?? null,
            promptVersion: SOCIAL_CAROUSEL_EXTRACTION_PROMPT_VERSION,
            promptHash: socialExtractionPromptHash(),
            contractVersion: SOCIAL_CAROUSEL_API_CONTRACT_VERSION,
            imageHashes: extractionInput.images.map((image) => image.contentHash),
            inputHash,
            retentionDays: providerArtifactRetentionDays(),
            expiresAt: new Date(Date.now() + providerArtifactRetentionDays() * 86_400_000).toISOString(),
          },
        } as Prisma.InputJsonValue,
      },
    });
    await input.client.socialPostImport.update({
      where: { id: socialImport.id },
      data: {
        warningMessage: review.reprocessingRecommended ? `REPROCESSING_RECOMMENDED: ${review.reasons.join("; ")}` : null,
        analysisSummary: {
          analysisMode: input.routingDecision?.mode ?? "AUTO",
          expectedEventCount: analysisSummaryNumber(socialImport.analysisSummary, "expectedEventCount"),
          modelTier,
          model: response.model,
          routingReason: input.routingDecision?.reason ?? "Modelo fornecido explicitamente",
          routingSignals: input.routingDecision?.signals ?? null,
          reviewStatus: review.status,
          canBulkApprove: review.canBulkApprove,
          reprocessingRecommended: review.reprocessingRecommended,
          reprocessingReasons: review.reasons,
          warnings: review.warnings,
          tokens: { input: response.usage.inputTokens, output: response.usage.outputTokens },
          estimatedCostUsd: response.usage.estimatedCostUsd,
          durationMs: response.usage.durationMs,
        } as unknown as Prisma.InputJsonValue,
      },
    });
    return { cached: false, unavailable: false, result: reconciled };
  } catch (error) {
      const message = error instanceof Error ? error.message : "Falha na análise multimodal";
    const structuredDiagnostic =
      error instanceof SocialStructuredOutputError ? error.diagnostic : null;
    await input.client.$transaction([
      input.client.socialExtractionRun.update({
        where: { id: run.id },
        data: {
          status: "FAILED",
          completedAt: new Date(),
          errorMessage: message,
          ...(structuredDiagnostic
            ? {
                durationMs: structuredDiagnostic.durationMs,
                inputTokens: structuredDiagnostic.inputTokens,
                outputTokens: structuredDiagnostic.outputTokens,
                cacheReadTokens: structuredDiagnostic.cacheReadTokens,
                cacheCreationTokens: structuredDiagnostic.cacheCreationTokens,
                stopReason: structuredDiagnostic.stopReason,
                requestId: sanitizeProviderRequestId(structuredDiagnostic.requestId),
                result: structuredDiagnostic as unknown as Prisma.InputJsonValue,
              }
            : {}),
        },
      }),
      input.client.socialPostImport.update({
        where: { id: socialImport.id },
        data: { status: "FAILED", errorMessage: message },
      }),
    ]);
    throw new Error(message);
  }
}

function providerArtifactRetentionDays() {
  const value = Number(process.env.SOCIAL_PROVIDER_ARTIFACT_RETENTION_DAYS ?? "90");
  return Number.isInteger(value) && value >= 1 && value <= 365 ? value : 90;
}

function analysisSummaryNumber(value: unknown, key: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = (value as Record<string, unknown>)[key];
  return typeof candidate === "number" ? candidate : null;
}

function sanitizeProviderRequestId(value: string | null) {
  if (!value || value.length <= 12) return value;
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

async function persistSocialExtraction(input: {
  client: PrismaClient;
  socialImport: {
    id: string;
    postUrl: string;
    profileHandle: string;
    publishedAt: Date | null;
    timezone: string;
    venueId: string | null;
    crawlRunId: string;
    agendaSourceId: string;
    slides: Array<{ id: string; position: number; contentHash: string; analysisStoragePath: string | null; mimeType: string; width: number; height: number }>;
  };
  result: ReturnType<typeof reconcileSocialExtraction>;
  actorUserId: string;
}) {
  const discoveredUrl = await input.client.discoveredUrl.findFirstOrThrow({
    where: { crawlRunId: input.socialImport.crawlRunId },
  });
  await input.client.$transaction(async (tx) => {
    for (const slide of input.result.slides) {
      const signals = extractSocialTextSignals(slide.rawText);
      await tx.socialPostSlide.update({
        where: {
          socialPostImportId_position: {
            socialPostImportId: input.socialImport.id,
            position: slide.index,
          },
        },
        data: {
          type: slide.type,
          classificationConfidence: slide.confidence,
          rawText: slide.rawText,
          normalizedText: normalizeEventTitle(slide.rawText),
          possibleDates: signals.possibleDates,
          evidenceRegions: { possibleTimes: signals.possibleTimes },
          warnings: slide.warnings,
        },
      });
    }
    for (const event of input.result.events) {
      await persistSocialEvent(tx as unknown as PrismaClient, {
        socialImport: input.socialImport,
        discoveredUrlId: discoveredUrl.id,
        event,
      });
    }
    const count = await tx.socialPostEvent.count({
      where: { socialPostImportId: input.socialImport.id, rejectedAt: null },
    });
    await tx.socialPostImport.update({
      where: { id: input.socialImport.id },
      data: {
        status: count ? "READY_FOR_REVIEW" : "PARTIAL",
        processedAt: new Date(),
        analysisSummary: {
          slides: input.result.slides.length,
          events: count,
          warnings: input.result.warnings,
        },
      },
    });
    await tx.crawlRun.update({
      where: { id: input.socialImport.crawlRunId },
      data: {
        status: "COMPLETED",
        startedAt: new Date(),
        completedAt: new Date(),
        pagesAttempted: 0,
        pagesFetched: 0,
        candidatesFound: count,
      },
    });
    await tx.auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        action: "SOCIAL_POST_IMPORT_ANALYZE",
        entityType: "SocialPostImport",
        entityId: input.socialImport.id,
        metadata: { candidates: count, automaticPublication: false },
      },
    });
  });
}

async function persistSocialEvent(
  client: PrismaClient,
  input: {
    socialImport: Parameters<typeof persistSocialExtraction>[0]["socialImport"];
    discoveredUrlId: string;
    event: SocialExtractedEvent;
  },
) {
  const temporal = normalizeSocialTimes({
    eventDate: input.event.eventDate.value,
    startTime: input.event.startTime.value,
    endTime: input.event.endTime.value,
    lastEntryTime: input.event.lastEntryTime.value,
    publishedAt: input.socialImport.publishedAt,
    timezone: input.socialImport.timezone,
  });
  const fingerprint = socialEventFingerprint({
    profileHandle: input.socialImport.profileHandle,
    title: input.event.title.value,
    startAt: temporal.startAt,
  });
  const venueCandidate =
    !input.socialImport.venueId && input.event.venueName.value
      ? await client.venueCandidate.upsert({
          where: {
            socialPostImportId_normalizedName: {
              socialPostImportId: input.socialImport.id,
              normalizedName: normalizeEventTitle(input.event.venueName.value),
            },
          },
          create: {
            socialPostImportId: input.socialImport.id,
            name: input.event.venueName.value,
            normalizedName: normalizeEventTitle(input.event.venueName.value),
            address: input.event.address.value,
            socialProfile: input.socialImport.profileHandle,
            sourceUrl: input.socialImport.postUrl,
            evidence: {
              venue: input.event.venueName,
              address: input.event.address,
            },
            confidence: Math.min(
              input.event.venueName.confidence,
              input.event.address.value ? input.event.address.confidence : 100,
            ),
            status: "READY_FOR_REVIEW",
          },
          update: {
            address: input.event.address.value,
            evidence: {
              venue: input.event.venueName,
              address: input.event.address,
            },
          },
        })
      : null;
  const requiredConfidence = Math.min(
    input.event.title.confidence,
    input.event.eventDate.confidence,
    input.event.startTime.confidence,
    input.event.venueName.confidence,
  );
  const hasConflict = Object.values(input.event).some(
    (value) => value && typeof value === "object" && "status" in value && value.status === "CONFLICTED",
  );
  const criticalWarnings = input.event.warnings.filter((warning) => warning.startsWith("[CRITICAL:"));
  const previous = await client.eventCandidate.findFirst({
    where: { crawlRunId: input.socialImport.crawlRunId, fingerprint },
  });
  const candidate = previous
    ? await client.eventCandidate.update({
        where: { id: previous.id },
        data: candidateData(),
      })
    : await client.eventCandidate.create({ data: candidateData() });
  function candidateData() {
    return {
      crawlRunId: input.socialImport.crawlRunId,
      venueId: input.socialImport.venueId,
      venueCandidateId: venueCandidate?.id ?? null,
      status: hasConflict ? ("CONFLICTED" as const) : ("READY_FOR_REVIEW" as const),
      title: input.event.title.value,
      normalizedTitle: input.event.title.value
        ? normalizeEventTitle(input.event.title.value)
        : null,
      startAt: temporal.startAt,
      endAt: temporal.endAt,
      lastEntryAt: temporal.lastEntryAt,
      timezone: input.socialImport.timezone,
      isFree: input.event.isFree.value,
      priceMin: input.event.minimumPrice.value,
      priceMax: input.event.maximumPrice.value,
      currency: input.event.currency.value,
      ticketUrl: input.event.ticketUrl.value,
      attractions: input.event.performers.value ?? [],
      hasOpenBar: input.event.hasOpenBar.value,
      openBarDescription: input.event.openBarDescription.value,
      canonicalUrl: input.socialImport.postUrl,
      fingerprint,
      fuzzyFingerprint: createHash("sha256")
        .update(normalizeEventTitle(input.event.title.value ?? ""))
        .digest("hex"),
      overallConfidence: hasConflict ? Math.min(requiredConfidence, 85) : requiredConfidence,
      fullyVerified: false,
      secondCheckStatus: hasConflict ? ("DIVERGED" as const) : ("MATCHED" as const),
      warnings: [
        ...input.event.warnings,
      ...(temporal.ambiguousYear ? ["Ano não confirmado"] : []),
        ...(input.event.ticketReference.value === "LINK_IN_BIO"
        ? ["Ingresso indicado como link da bio; URL não preenchida"]
          : []),
      ],
      criticalWarnings: [...new Set([...(hasConflict ? ["Conflito entre slides"] : []), ...criticalWarnings])],
      collectedAt: new Date(),
      verifiedAt: new Date(),
    };
  }
  await client.eventCandidateSource.upsert({
    where: {
      candidateId_sourceUrl: {
        candidateId: candidate.id,
        sourceUrl: input.socialImport.postUrl,
      },
    },
    create: {
      candidateId: candidate.id,
      agendaSourceId: input.socialImport.agendaSourceId,
      discoveredUrlId: input.discoveredUrlId,
      sourceUrl: input.socialImport.postUrl,
      sourceRole: "SOCIAL_OFFICIAL_MANUAL_IMPORT",
      confidence: 85,
      contentHash: input.socialImport.slides.map((slide) => slide.contentHash).join(":"),
    },
    update: { lastSeenAt: new Date(), confidence: 85 },
  });
  await client.extractedEventField.deleteMany({
    where: { candidateId: candidate.id, sourceType: "SOCIAL_CAROUSEL" },
  });
  const fieldEntries = Object.entries(input.event).filter(
    ([, value]) => value && typeof value === "object" && "status" in value,
  );
  if (fieldEntries.length) {
    await client.extractedEventField.createMany({
      data: fieldEntries.map(([fieldName, field]) => {
        const value = field as {
          value: unknown;
          status: string;
          confidence: number;
          evidence: string | null;
        };
        return {
          candidateId: candidate.id,
          fieldName,
          value: value.value === undefined ? Prisma.JsonNull : (value.value as Prisma.InputJsonValue),
          status: value.status === "INFERRED_FROM_EXPLICIT_RULE"
            ? "INFERRED"
            : value.status === "UNSUPPORTED_BY_EVIDENCE" || value.status === "YEAR_AMBIGUOUS"
              ? "AMBIGUOUS"
              : value.status,
          confidence: value.confidence,
          sourceUrl: input.socialImport.postUrl,
          sourceType: "SOCIAL_CAROUSEL",
          extractionMethod: "MULTIMODAL_RECONCILIATION",
          evidence: value.evidence,
          collectionPass: 2,
        };
      }) as Prisma.ExtractedEventFieldCreateManyInput[],
    });
  }
  await client.socialPostEvent.upsert({
    where: {
      socialPostImportId_temporaryId: {
        socialPostImportId: input.socialImport.id,
        temporaryId: input.event.temporaryId,
      },
    },
    create: {
      socialPostImportId: input.socialImport.id,
      candidateId: candidate.id,
      temporaryId: input.event.temporaryId,
      extractionPayload: input.event as Prisma.InputJsonValue,
      reconciledPayload: {
        startAt: temporal.startAt?.toISOString() ?? null,
        endAt: temporal.endAt?.toISOString() ?? null,
        lastEntryAt: temporal.lastEntryAt?.toISOString() ?? null,
        ambiguousYear: temporal.ambiguousYear,
      },
    },
    update: {
      candidateId: candidate.id,
      extractionPayload: input.event as Prisma.InputJsonValue,
      reconciledPayload: {
        startAt: temporal.startAt?.toISOString() ?? null,
        endAt: temporal.endAt?.toISOString() ?? null,
        lastEntryAt: temporal.lastEntryAt?.toISOString() ?? null,
        ambiguousYear: temporal.ambiguousYear,
      },
      rejectedAt: null,
    },
  });
  if (input.event.coverSlideIndex !== null) {
    const slide = input.socialImport.slides.find(
      (item) => item.position === input.event.coverSlideIndex,
    );
    if (slide) {
      await client.mediaCandidate.upsert({
        where: {
          type_url_sourceUrl: {
            type: "EVENT_COVER",
            url: `social-evidence://${input.socialImport.id}/${slide.position}`,
            sourceUrl: input.socialImport.postUrl,
          },
        },
        create: {
          candidateId: candidate.id,
          venueId: input.socialImport.venueId,
          agendaSourceId: input.socialImport.agendaSourceId,
          socialPostSlideId: slide.id,
          type: "EVENT_COVER",
          url: `social-evidence://${input.socialImport.id}/${slide.position}`,
          sourceUrl: input.socialImport.postUrl,
          mimeType: slide.mimeType,
          width: slide.width,
          height: slide.height,
          contentHash: slide.contentHash,
          confidence: 90,
          discoveryMethod: "SOCIAL_EVENT_DETAIL_SLIDE",
          status: "NEEDS_REVIEW",
          rightsStatus: "RIGHTS_UNVERIFIED",
        },
        update: {
          candidateId: candidate.id,
          socialPostSlideId: slide.id,
          status: "NEEDS_REVIEW",
          rightsStatus: "RIGHTS_UNVERIFIED",
        },
      });
    }
  }
}

export async function createSocialDrafts(input: {
  client: PrismaClient;
  importId: string;
  actorUserId: string;
  environment?: Record<string, string | undefined>;
}) {
  await assertSocialDatabaseSafety({ client: input.client, operation: "WRITE", environment: input.environment });
  const socialImport = await input.client.socialPostImport.findUniqueOrThrow({
    where: { id: input.importId },
    include: {
      events: {
        where: { rejectedAt: null },
        include: { candidate: { include: { fields: true } } },
      },
    },
  });
  let created = 0;
  await input.client.$transaction(async (tx) => {
    for (const item of socialImport.events) {
      const candidate = item.candidate;
      if (candidate.draftId || !candidate.title) continue;
      const draft = await tx.importedEventDraft.create({
        data: {
          agendaSourceId: socialImport.agendaSourceId,
          venueId: candidate.venueId,
          submittedById: input.actorUserId,
          title: candidate.title,
          normalizedTitle: candidate.normalizedTitle ?? normalizeEventTitle(candidate.title),
          description: candidate.description,
          startAt: candidate.startAt,
          endAt: candidate.endAt,
          lastEntryAt: candidate.lastEntryAt,
          timezone: candidate.timezone,
          priceMin: candidate.priceMin,
          priceMax: candidate.priceMax,
          isFree: candidate.isFree,
          hasOpenBar: candidate.hasOpenBar ?? false,
          openBarDescription: candidate.openBarDescription,
          externalUrl: candidate.ticketUrl,
          sourceUrl: socialImport.postUrl,
          confidence: candidate.overallConfidence / 100,
          status: "PENDING_REVIEW",
          deduplicationKey: candidate.fingerprint,
          rawPayload: {
            socialPostImportId: socialImport.id,
            socialPostEventId: item.id,
            venueCandidateId: candidate.venueCandidateId,
            extraction: item.extractionPayload,
            reconciliation: item.reconciledPayload,
            fields: candidate.fields.map((field) => ({
              name: field.fieldName,
              value: field.value,
              status: field.status,
              confidence: field.confidence,
              evidence: field.evidence,
            })),
          },
          rawPayloadExpiresAt: new Date(Date.now() + 90 * 86_400_000),
          validationIssues: {
            warnings: candidate.warnings,
            criticalWarnings: candidate.criticalWarnings,
            automaticPublication: false,
          },
        },
      });
      await tx.eventCandidate.update({
        where: { id: candidate.id },
        data: { draftId: draft.id, status: "DRAFT_CREATED", fullyVerified: false },
      });
      await tx.draftReviewHistory.create({
        data: {
          draftId: draft.id,
          actorUserId: input.actorUserId,
          action: "SOCIAL_IMPORT_DRAFT_CREATE",
          toStatus: "PENDING_REVIEW",
        },
      });
      created++;
    }
    await tx.socialPostImport.update({
      where: { id: socialImport.id },
      data: {
        status: "DRAFTS_CREATED",
        draftsCreated: { increment: created },
      },
    });
    await tx.crawlRun.update({
      where: { id: socialImport.crawlRunId },
      data: { draftsCreated: { increment: created }, autoPublished: 0 },
    });
    await tx.auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        action: "SOCIAL_IMPORT_DRAFTS_CREATE",
        entityType: "SocialPostImport",
        entityId: socialImport.id,
        metadata: { created, published: 0 },
      },
    });
  });
  return { created };
}

export async function rejectSocialEvent(input: {
  client: PrismaClient;
  socialPostEventId: string;
  actorUserId: string;
  environment?: Record<string, string | undefined>;
}) {
  await assertSocialDatabaseSafety({ client: input.client, operation: "WRITE", environment: input.environment });
  const item = await input.client.socialPostEvent.update({
    where: { id: input.socialPostEventId },
    data: { rejectedAt: new Date(), candidate: { update: { status: "REJECTED" } } },
  });
  await input.client.auditLog.create({
    data: {
      actorUserId: input.actorUserId,
      action: "SOCIAL_IMPORT_EVENT_REJECT",
      entityType: "SocialPostEvent",
      entityId: item.id,
    },
  });
}

export async function discardSocialImportFiles(input: {
  client: PrismaClient;
  importId: string;
  actorUserId: string;
  environment?: Record<string, string | undefined>;
}) {
  await assertSocialDatabaseSafety({ client: input.client, operation: "STORAGE_WRITE", environment: input.environment });
  const item = await input.client.socialPostImport.findUniqueOrThrow({
    where: { id: input.importId },
    include: { slides: { include: { mediaAssets: true } } },
  });
  const failures: Array<{ assetId: string; provider: string; error: string }> = [];
  for (const asset of item.slides.flatMap((slide) => slide.mediaAssets)) {
    if (asset.deletedAt) continue;
    try {
      const storage = socialMediaStorageForProvider(asset.provider, input.environment ?? process.env);
      await storage.delete(storedAsset(asset));
      await input.client.socialMediaAsset.update({ where: { id: asset.id }, data: { deletedAt: new Date() } });
    } catch (error) {
      failures.push({ assetId: asset.id, provider: asset.provider, error: sanitizeSocialStorageError(error) });
    }
  }
  if (failures.length) {
    await input.client.auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        action: "SOCIAL_IMPORT_STORAGE_DELETE_FAILED",
        entityType: "SocialPostImport",
        entityId: item.id,
        metadata: { failures },
      },
    });
    throw new Error(`Falha ao excluir ${failures.length} asset(s) da importação`);
  }
  await input.client.$transaction(async (tx) => {
    await tx.socialPostImport.update({
      where: { id: item.id },
      data: { status: "DISCARDED", discardedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        action: "SOCIAL_IMPORT_DISCARD",
        entityType: "SocialPostImport",
        entityId: item.id,
      },
    });
  });
}

function storedAsset(asset: {
  provider: "LOCAL" | "CLOUDINARY";
  storageKey: string;
  publicId: string | null;
  assetId: string | null;
  resourceType: string | null;
  deliveryType: string | null;
  format: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  fileSize: number | null;
}): StoredSocialMediaAsset {
  return { ...asset };
}

function legacyLocalAsset(
  storagePath: string | null,
  mimeType: string,
  width: number | null,
  height: number | null,
): StoredSocialMediaAsset {
  if (!storagePath) throw new Error("Asset de análise não encontrado");
  return {
    provider: "LOCAL",
    storageKey: storagePath,
    publicId: null,
    assetId: null,
    resourceType: "image",
    deliveryType: "local",
    format: "jpg",
    mimeType,
    width,
    height,
    fileSize: null,
  };
}

export function socialFixtureManifestPaths() {
  return {
    weeklySchedule: "tests/fixtures/social/tangie/weekly-schedule.png",
    eventDetail: "tests/fixtures/social/tangie/mete-fixa.png",
    metadata: "tests/fixtures/social/tangie/post.json",
  };
}

export async function readFixtureIfPresent(filePath: string) {
  try {
    return await readFile(filePath);
  } catch {
    return null;
  }
}
