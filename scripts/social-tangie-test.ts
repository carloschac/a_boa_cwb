import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import sharp from "sharp";
import {
  socialCarouselExtractionInputSchema,
  socialCarouselExtractionResultSchema,
  type SocialCarouselExtractionInput,
  type SocialExtractedEvent,
} from "../src/features/discovery/social/contracts";
import {
  assessSocialExtractionIntegrity,
  decomposeSocialEventTitle,
  estimateSocialManualCorrections,
  normalizeSocialDateValue,
  normalizeSocialExtraction,
  normalizeSocialTimeValue,
  reconcileSocialExtraction,
} from "../src/features/discovery/social/domain";
import {
  buildSocialExtractionAuditReport,
  buildSocialReconciliationAuditReport,
} from "../src/features/discovery/social/audit-report";
import { parseWithCompleteZodDiagnostics } from "../src/features/discovery/social/zod-diagnostics";
import { emitSocialImagePreflight, type SocialImagePreflightItem } from "../src/features/discovery/social/image-preflight";
import { tangieExtractionResponseFixture } from "../tests/fixtures/social/tangie/extraction-response.fixture";
import { SOCIAL_CAROUSEL_API_CONTRACT_VERSION } from "../src/features/discovery/social/api-contract";
import { SOCIAL_CAROUSEL_EXTRACTION_PROMPT_VERSION } from "../src/features/discovery/ai/prompts/social-carousel-extraction-v1";
import { validateSocialExtractionEditorial } from "../src/features/discovery/social/editorial-validation";

const FIXTURE_MODE = "FIXTURE_MODE";
const REAL_ANTHROPIC_MODE = "REAL_ANTHROPIC_MODE";
const root = path.resolve("tests/fixtures/social/tangie");
const anthropicArtifactRoot = path.resolve("tmp/anthropic");
const compactResponsePath = path.join(anthropicArtifactRoot, "tangie-haiku-compact-response.json");
const runMetadataPath = path.join(anthropicArtifactRoot, "tangie-haiku-run-metadata.json");
const execFileAsync = promisify(execFile);

const manifestSchema = z.object({
  fixtureOnly: z.boolean(),
  persist: z.literal(false),
  postUrl: z.url(),
  caption: z.string().max(20_000).nullable(),
  profileHandle: z.string().min(1),
  venueName: z.string().min(1),
  timezone: z.string().min(1),
  publishedAt: z.iso.datetime({ offset: true }),
  originalSlideNumbers: z.array(z.number().int().positive()).length(2),
  expectedDates: z.array(z.string()).min(1).max(4),
  expectedDetail: z.object({
    title: z.string(), eventDate: z.string(), startTime: z.string(), endTime: z.string(),
    address: z.string(), ageRestriction: z.number().nullable(), ticketPlatform: z.string(),
    ticketUrl: z.string().nullable(), currency: z.string().nullable(),
    performers: z.array(z.string()), promotion: z.string(),
  }).strict(),
  ambiguousVisualText: z.object({ rawObserved: z.string(), editorialKnownValue: z.string().nullable() }).strict(),
  fixtureObservation: z.string(),
  responseFixture: z.literal("extraction-response.fixture.ts"),
  requiredImageFiles: z.array(z.string()).min(1).max(8),
}).strict();

async function main() {
  const args = new Set(process.argv.slice(2));
  const realMode = args.has("--real");
  const mode = realMode ? REAL_ANTHROPIC_MODE : FIXTURE_MODE;
  console.log(`MODE=${mode}`);
  if (!realMode) console.log("Nenhuma chamada externa ser\u00e1 realizada.");

  const rawManifest: unknown = JSON.parse(
    await readFile(path.join(root, "post.json"), "utf8"),
  );
  const manifest = parseWithCompleteZodDiagnostics(
    "TANGIE_MANIFEST",
    manifestSchema,
    rawManifest,
  );
  const builtInput = await buildExtractionInput(manifest);
  const extractionInput = builtInput.input;
  parseWithCompleteZodDiagnostics(
    "SOCIAL_CAROUSEL_EXTRACTION_INPUT",
    socialCarouselExtractionInputSchema,
    extractionInput,
  );
  console.log(`CAPTION_NULL_ACCEPTED=${extractionInput.caption === null}`);
  emitSocialImagePreflight({
    images: builtInput.imageReport,
    imageCount: builtInput.imageReport.length,
    totalSentBytes: builtInput.imageReport.reduce((sum, image) => sum + image.sentBytes, 0),
    maximumDimension: 1_600,
    jpegQuality: 84,
  });

  if (!realMode) {
    if (!manifest.fixtureOnly) {
      throw new Error("FIXTURE_MODE exige fixtureOnly=true");
    }
    const result = parseWithCompleteZodDiagnostics(
      "SOCIAL_CAROUSEL_EXTRACTION_RESULT_FIXTURE",
      socialCarouselExtractionResultSchema,
      tangieExtractionResponseFixture,
    );
    const normalizationContext = { publishedAt: extractionInput.publishedAt, timezone: extractionInput.timezone };
    const normalized = normalizeSocialExtraction(result, normalizationContext);
    const validated = validateSocialExtractionEditorial(normalized);
    const reconciled = reconcileSocialExtraction(validated.result, normalizationContext);
    const dates = reconciled.events.map((event) => event.eventDate.value);
    if (JSON.stringify(dates) !== JSON.stringify(manifest.expectedDates)) {
      throw new Error(`Datas divergentes: esperado=${JSON.stringify(manifest.expectedDates)} recebido=${JSON.stringify(dates)}`);
    }
    const detail = reconciled.events.find((event) =>
      event.eventDate.value === manifest.expectedDetail.eventDate &&
      semanticTitleSimilarity(event.title.value, manifest.expectedDetail.title) >= 0.5
    );
    if (
      detail?.title.value !== manifest.expectedDetail.title ||
      detail.eventDate.value !== manifest.expectedDetail.eventDate ||
      detail.startTime.value !== manifest.expectedDetail.startTime ||
      detail.endTime.value !== manifest.expectedDetail.endTime ||
      detail.address.value !== manifest.expectedDetail.address ||
      detail.ageRestriction.value !== manifest.expectedDetail.ageRestriction ||
      detail.ticketPlatform.value !== manifest.expectedDetail.ticketPlatform ||
      detail.ticketUrl.value !== manifest.expectedDetail.ticketUrl ||
      detail.currency.value !== manifest.expectedDetail.currency ||
      JSON.stringify(detail.performers.value) !== JSON.stringify(manifest.expectedDetail.performers) ||
      result.generalInformation.promotion !== manifest.expectedDetail.promotion
    ) {
      throw new Error("O slide detalhado da resposta fixture diverge do manifest");
    }
    console.log(JSON.stringify({
      mode,
      fixture: "tests/fixtures/social/tangie/extraction-response.fixture.ts",
      slidesValidated: result.slides.length,
      eventsValidated: result.events.length,
      detailedSlideEvent: detail?.title.value,
      caption: result ? extractionInput.caption : null,
      externalCalls: 0,
      databaseAccess: false,
      publications: 0,
      status: "PASS",
    }, null, 2));
    return;
  }

  if (manifest.fixtureOnly) throw new Error("REAL_ANTHROPIC_MODE exige fixtureOnly=false");
  if (!args.has("--confirm-single-call")) throw new Error("REAL_ANTHROPIC_MODE exige --confirm-single-call");
  const dotenv = await import("dotenv");
  dotenv.config({ path: ".env.local", quiet: true });
  if (process.env.ALLOW_REAL_ANTHROPIC !== "1") throw new Error("REAL_ANTHROPIC_MODE exige ALLOW_REAL_ANTHROPIC=1");
  if (process.env.CONFIRM_SINGLE_ANTHROPIC_CALL !== "1") throw new Error("REAL_ANTHROPIC_MODE exige CONFIRM_SINGLE_ANTHROPIC_CALL=1");
  console.log("DATABASE_ACCESS=false");
  console.log("PERSIST=false");
  console.log("MAX_EXTERNAL_CALLS=1");

  const [{ AnthropicSocialCarouselProvider, socialExtractionPromptHash, socialMaxTokens }, { getAnthropicConfig }] = await Promise.all([
    import("../src/features/discovery/social/anthropic-provider"),
    import("../src/features/discovery/ai/config"),
  ]);
  const anthropicConfig = getAnthropicConfig();
  const configuredSocialMaxTokens = socialMaxTokens(anthropicConfig);
  console.log(`MAX_OUTPUT_TOKENS=${configuredSocialMaxTokens}`);
  console.log(`MODEL=${anthropicConfig.model}`);
  const codeState = await getCodeState();
  await mkdir(anthropicArtifactRoot, { recursive: true });
  let compactResponseSaved = false;
  const response = await new AnthropicSocialCarouselProvider({
    config: anthropicConfig,
    maxAttempts: 1,
    maxTokens: configuredSocialMaxTokens,
    onCompactResponse: async (compact) => {
      await writeJsonFile(compactResponsePath, compact);
      compactResponseSaved = true;
      console.log(`COMPACT_RESPONSE_SAVED=${compactResponsePath}`);
    },
  }).extract(extractionInput);
  if (!compactResponseSaved) throw new Error("A resposta compacta não foi preservada antes da hidratação");
  await writeJsonFile(runMetadataPath, {
    model: response.model,
    requestId: sanitizeRequestId(response.usage.requestId),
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
    codeState,
    imageHashes: extractionInput.images.map((image) => ({
      internalIndex: image.index,
      originalSlideNumber: image.originalSlideNumber ?? null,
      sha256: image.contentHash,
    })),
    promptVersion: SOCIAL_CAROUSEL_EXTRACTION_PROMPT_VERSION,
    promptHash: socialExtractionPromptHash(),
    contractVersion: SOCIAL_CAROUSEL_API_CONTRACT_VERSION,
    persist: false,
    databaseAccess: false,
    publications: 0,
  });
  console.log(`RUN_METADATA_SAVED=${runMetadataPath}`);
  const editorial = parseWithCompleteZodDiagnostics(
    "SOCIAL_CAROUSEL_EDITORIAL_RESULT",
    socialCarouselExtractionResultSchema,
    response.result,
  );
  const normalizationContext = { publishedAt: extractionInput.publishedAt, timezone: extractionInput.timezone };
  const normalized = normalizeSocialExtraction(editorial, normalizationContext);
  const validated = validateSocialExtractionEditorial(normalized);
  console.log("EXTRACTION_AUDIT_BEFORE_RECONCILIATION=" + JSON.stringify(
    buildSocialExtractionAuditReport(validated.result), null, 2,
  ));
  const reconciliationAudit = buildSocialReconciliationAuditReport(validated.result);
  const reconciled = reconcileSocialExtraction(validated.result, normalizationContext);
  const detail = reconciled.events.find((event) =>
    event.eventDate.value === "2026-08-06" &&
    semanticTitleSimilarity(event.title.value, "Mete Fixa") >= 0.5
  );
  const expectedWeekly = [
    { title: "Mete Fixa", date: "2026-08-06", start: "20:00", end: "03:00" },
    { title: "Giro dos Artistas", date: "2026-08-07", start: "20:00", end: "03:00" },
    { title: "Tangie Mandela", date: "2026-08-08", start: "20:00", end: "03:00" },
    { title: "Baile do Lula e as Dilmetes", date: "2026-08-09", start: "18:00", end: "00:00" },
  ];
  const differences: string[] = [];
  for (const expected of expectedWeekly) {
    const candidate = reconciled.events.find((event) =>
      event.eventDate.value === normalizeSocialDateValue(expected.date) &&
      semanticTitleSimilarity(event.title.value, expected.title) >= 0.5
    );
    if (!candidate) differences.push(`Evento esperado ausente ou semanticamente divergente: ${expected.date} — ${expected.title}`);
    else {
      compareExpected(differences, `${expected.title} início`, normalizeSocialTimeValue(candidate.startTime.value), expected.start);
      compareExpected(differences, `${expected.title} encerramento`, normalizeSocialTimeValue(candidate.endTime.value), expected.end);
    }
  }
  if (!detail) differences.push("Detalhe Mete Fixa não identificado");
  else {
    compareExpected(differences, "Mete Fixa início", normalizeSocialTimeValue(detail.startTime.value), "20:00");
    compareExpected(differences, "Mete Fixa encerramento", normalizeSocialTimeValue(detail.endTime.value), "03:00");
    compareExpected(differences, "Mete Fixa idade mínima", detail.ageRestriction.value, null);
    compareExpected(differences, "Mete Fixa open bar", detail.hasOpenBar.value, null);
    compareExpected(differences, "Mete Fixa ticket URL", detail.ticketUrl.value, null);
    compareExpected(differences, "Mete Fixa moeda", detail.currency.value, null);
  }
  const fields = detail ? classifyFields(detail) : { confirmed: [], inferred: [], ambiguous: [], absent: [] };
  const integrityIssues = assessSocialExtractionIntegrity(reconciled);
  const possibleInventions = new Set(
    integrityIssues.filter((issue) => issue.kind === "POSSIBLE_INVENTION").map((issue) => issue.field),
  );
  console.log("CONTROLLED_REAL_CALL_REPORT=" + JSON.stringify({
    model: response.model,
    httpStatus: 200,
    requestId: sanitizeRequestId(response.usage.requestId),
    stopReason: response.usage.stopReason,
    externalCalls: 1,
    tokens: {
      input: response.usage.inputTokens,
      output: response.usage.outputTokens,
      cacheRead: response.usage.cacheReadTokens,
      cacheCreation: response.usage.cacheCreationTokens,
    },
    durationMs: response.usage.durationMs,
    estimatedCostUsd: response.usage.estimatedCostUsd,
    images: extractionInput.images.map((image, index) => ({
      file: manifest.requiredImageFiles[index],
      internalIndex: image.index,
      originalSlideNumber: image.originalSlideNumber,
      bytes: Buffer.from(image.base64, "base64").length,
      width: image.width,
      height: image.height,
      mimeType: image.mimeType,
    })),
    slides: reconciled.slides.map((slide) => ({ index: slide.index, originalSlideNumber: manifest.originalSlideNumbers[slide.index], type: slide.type, confidence: slide.confidence, warnings: slide.warnings })),
    extractedEventsBeforeReconciliation: buildSocialExtractionAuditReport(validated.result),
    editorialWarnings: validated.warnings,
    reconciliation: reconciliationAudit,
    weeklyEvents: reconciled.events.map((event) => ({ title: event.title.value, date: event.eventDate.value, start: event.startTime.value, end: event.endTime.value })),
    meteFixa: detail ? {
      title: detail.title, date: detail.eventDate, start: detail.startTime,
      end: detail.endTime, venue: detail.venueName, address: detail.address,
      performers: detail.performers.value?.map((name) => ({ name, confidence: detail.performers.confidence, evidence: detail.performers.evidence })) ?? [],
      ticketPlatform: detail.ticketPlatform, promotion: editorial.generalInformation.promotion ?? null,
      ageRestriction: detail.ageRestriction, hasOpenBar: detail.hasOpenBar,
      ticketUrl: detail.ticketUrl, currency: detail.currency,
    } : null,
    fields,
    integrityIssues,
    avoidedInventions: {
      currencyFromSymbol: !possibleInventions.has("currency"),
      ticketUrlFromReference: !possibleInventions.has("ticketUrl"),
      ageRestriction: !possibleInventions.has("ageRestriction"),
      openBarFromPromotion: !possibleInventions.has("hasOpenBar"),
      lastEntryTime: !possibleInventions.has("lastEntryTime"),
      ticketPlatform: !possibleInventions.has("ticketPlatform"),
    },
    sentinelConversion: "PASS — nenhuma sentinela presente no contrato editorial",
    editorialZodValidation: "PASS",
    compactResponsePath,
    runMetadataPath,
    differences,
    estimatedManualCorrections: estimateSocialManualCorrections(reconciled, expectedWeekly),
    persist: false,
    databaseAccess: false,
    publications: 0,
  }, null, 2));
}

async function writeJsonFile(filePath: string, value: unknown) {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "w" });
}

async function getCodeState() {
  const [{ stdout: commit }, { stdout: status }] = await Promise.all([
    execFileAsync("git", ["rev-parse", "HEAD"], { cwd: process.cwd(), windowsHide: true }),
    execFileAsync("git", ["status", "--porcelain"], { cwd: process.cwd(), windowsHide: true }),
  ]);
  const normalizedStatus = status.trim();
  return {
    commit: commit.trim(),
    dirty: Boolean(normalizedStatus),
    workingTreeStatusSha256: createHash("sha256").update(normalizedStatus).digest("hex"),
  };
}

function semanticTitleSimilarity(left: string | null, right: string) {
  const leftTitle = decomposeSocialEventTitle(left ?? "").normalizedTitle;
  const rightTitle = decomposeSocialEventTitle(right).normalizedTitle;
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim();
  const leftTokens = new Set(normalize(leftTitle).split(" ").filter(Boolean));
  const rightTokens = new Set(normalize(rightTitle).split(" ").filter(Boolean));
  if (!leftTokens.size || !rightTokens.size) return 0;
  return [...leftTokens].filter((token) => rightTokens.has(token)).length / new Set([...leftTokens, ...rightTokens]).size;
}

function compareExpected(differences: string[], field: string, received: unknown, expected: unknown) {
  if (received !== expected) differences.push(`${field}: esperado=${JSON.stringify(expected)} recebido=${JSON.stringify(received)}`);
}

function classifyFields(event: SocialExtractedEvent) {
  const result: Record<"confirmed" | "inferred" | "ambiguous" | "absent", string[]> = {
    confirmed: [], inferred: [], ambiguous: [], absent: [],
  };
  for (const [name, value] of Object.entries(event)) {
    if (!value || typeof value !== "object" || !("status" in value)) continue;
    const status = value.status;
    if (status === "CONFIRMED") result.confirmed.push(name);
    else if (status === "INFERRED" || status === "INFERRED_FROM_EXPLICIT_RULE") result.inferred.push(name);
    else if (status === "AMBIGUOUS" || status === "CONFLICTED" || status === "YEAR_AMBIGUOUS" || status === "UNSUPPORTED_BY_EVIDENCE") result.ambiguous.push(name);
    else result.absent.push(name);
  }
  return result;
}

function sanitizeRequestId(requestId: string | null) {
  if (!requestId) return null;
  return requestId.length <= 12 ? requestId : `${requestId.slice(0, 8)}…${requestId.slice(-4)}`;
}

async function buildExtractionInput(
  manifest: z.infer<typeof manifestSchema>,
): Promise<{ input: SocialCarouselExtractionInput; imageReport: SocialImagePreflightItem[] }> {
  const builtImages = await Promise.all(manifest.requiredImageFiles.map(async (name, index) => {
    const buffer = await readFile(path.join(root, name));
    const metadata = await sharp(buffer).metadata();
    if (!metadata.width || !metadata.height || !metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) {
      throw new Error(`Imagem fixture invÃ¡lida: ${name}`);
    }
    const processed = await sharp(buffer, { failOn: "warning" })
      .rotate()
      .resize({ width: 1_600, height: 1_600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    const originalSlideNumber = manifest.originalSlideNumbers[index]!;
    return {
      image: {
        index,
        originalSlideNumber,
        mimeType: "image/jpeg" as const,
        base64: processed.data.toString("base64"),
        contentHash: createHash("sha256").update(buffer).digest("hex"),
        width: processed.info.width,
        height: processed.info.height,
        localText: null,
      },
      report: {
        name,
        internalIndex: index,
        originalSlideNumber,
        originalFormat: metadata.format,
        originalWidth: metadata.width,
        originalHeight: metadata.height,
        originalBytes: buffer.length,
        sentFormat: "jpeg",
        sentWidth: processed.info.width,
        sentHeight: processed.info.height,
        sentBytes: processed.data.length,
        reductionFactor: Number((buffer.length / processed.data.length).toFixed(3)),
        reductionPercent: Number(((1 - processed.data.length / buffer.length) * 100).toFixed(2)),
      },
    };
  }));
  const input: SocialCarouselExtractionInput = {
    postUrl: manifest.postUrl,
    profileHandle: manifest.profileHandle,
    caption: manifest.caption,
    publishedAt: manifest.publishedAt,
    timezone: manifest.timezone,
    venueName: manifest.venueName,
    images: builtImages.map(({ image }) => image),
  };
  return { input, imageReport: builtImages.map(({ report }) => report) };
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Falha local nÃ£o identificada");
  process.exit(1);
});
