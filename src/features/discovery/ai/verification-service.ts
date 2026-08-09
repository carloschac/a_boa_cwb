import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { toAuditJson, writeAudit } from "@/features/audit/audit";
import { AnthropicEventVerificationProvider, promptHash } from "./anthropic-provider";
import { buildEventVerificationInput } from "./input";
import type { EventVerificationInput, EventVerificationProvider } from "./contracts";
import { EVENT_VERIFICATION_PROMPT_VERSION } from "./prompts/event-verification-v1";
import { DEFAULT_ANTHROPIC_REQUEST_TIMEOUT_MS, getAnthropicConfig } from "./config";

export async function verifyCandidateWithAi(input: {
  client: PrismaClient;
  candidateId: string;
  actorUserId: string;
  force?: boolean;
  provider?: EventVerificationProvider;
}) {
  const candidate = await input.client.eventCandidate.findUnique({
    where: { id: input.candidateId },
    include: { fields: true, sources: { include: { agendaSource: true } }, crawlRun: true },
  });
  if (!candidate) throw new Error("Candidato não encontrado");
  if (["REJECTED", "DUPLICATE", "STALE"].includes(candidate.status)) throw new Error("Este candidato não pode ser enviado à IA");
  if (!candidate.title || !candidate.startAt || !candidate.venueId) throw new Error("Candidato sem campos mínimos para verificação");
  const settings = await input.client.discoverySettings.findUnique({ where: { id: "global" } });
  if (settings?.aiVerificationMode === "OFF") throw new Error("Verificação com IA está desabilitada");
  const config = input.provider
    ? { apiKey: "mock", model: "mock", effort: "medium" as const, maxTokens: 4096, maxVerificationsPerRun: 10, requestTimeoutMs: DEFAULT_ANTHROPIC_REQUEST_TIMEOUT_MS }
    : getAnthropicConfig();
  const usedInRun = await input.client.verificationRun.count({ where: { candidate: { crawlRunId: candidate.crawlRunId }, provider: "ANTHROPIC" } });
  if (usedInRun >= config.maxVerificationsPerRun) throw new Error("Limite de verificações com IA desta execução atingido");
  const verificationInput = buildInput(candidate);
  const built = buildEventVerificationInput(verificationInput);
  const cached = await input.client.verificationRun.findFirst({
    where: { candidateId: candidate.id, inputHash: built.hash, promptVersion: EVENT_VERIFICATION_PROMPT_VERSION, status: "PASSED" },
    orderBy: { createdAt: "desc" },
  });
  if (cached && !input.force) return { cached: true, run: cached };
  const provider = input.provider ?? new AnthropicEventVerificationProvider({ config });
  const run = await input.client.verificationRun.create({
    data: { candidateId: candidate.id, provider: provider.name === "ANTHROPIC" ? "ANTHROPIC" : "MOCK", model: config.model, effort: config.effort, promptVersion: EVENT_VERIFICATION_PROMPT_VERSION, promptHash: promptHash(), inputHash: built.hash, status: "RUNNING", startedAt: new Date() },
  });
  const started = Date.now();
  try {
    const response = await provider.verify(verificationInput);
    const hasConflict = response.result.criticalConflicts.length > 0 || Object.values(response.result.fields).some((field) => field.status === "CONFLICT");
    const completed = await input.client.$transaction(async (tx) => {
      const saved = await tx.verificationRun.update({
        where: { id: run.id },
        data: { status: hasConflict ? "CONFLICTED" : "PASSED", completedAt: new Date(), durationMs: Date.now() - started, inputTokens: response.usage.inputTokens, outputTokens: response.usage.outputTokens, cacheReadTokens: response.usage.cacheReadTokens, cacheCreationTokens: response.usage.cacheCreationTokens, stopReason: response.usage.stopReason, requestId: response.usage.requestId, result: toAuditJson(response.result) },
      });
      if (hasConflict) await tx.eventCandidate.update({ where: { id: candidate.id }, data: { status: "CONFLICTED", fullyVerified: false, overallConfidence: { decrement: Math.min(candidate.overallConfidence, 10) }, criticalWarnings: toAuditJson([...jsonStringArray(candidate.criticalWarnings), ...response.result.criticalConflicts]) } });
      await writeAudit(tx, { actorUserId: input.actorUserId, action: "DISCOVERY_AI_VERIFY", entityType: "EventCandidate", entityId: candidate.id, metadata: { verificationRunId: run.id, provider: provider.name, promptVersion: EVENT_VERIFICATION_PROMPT_VERSION, hasConflict } });
      return saved;
    });
    return { cached: false, run: completed };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Falha na verificação";
    const failed = await input.client.verificationRun.update({ where: { id: run.id }, data: { status: /indisponível|limite|timeout/i.test(message) ? "UNAVAILABLE" : "FAILED", completedAt: new Date(), durationMs: Date.now() - started, errorMessage: message } });
    return { cached: false, run: failed };
  }
}

function buildInput(candidate: Prisma.EventCandidateGetPayload<{ include: { fields: true; sources: { include: { agendaSource: true } }; crawlRun: true } }>): EventVerificationInput {
  const source = candidate.sources[0];
  return {
    candidate: {
      title: candidate.title,
      venueId: candidate.venueId,
      startAt: candidate.startAt?.toISOString() ?? null,
      lastEntryAt: candidate.lastEntryAt?.toISOString() ?? null,
      endAt: candidate.endAt?.toISOString() ?? null,
      isFree: candidate.isFree,
      priceMin: candidate.priceMin?.toString() ?? null,
      priceMax: candidate.priceMax?.toString() ?? null,
      ticketUrl: candidate.ticketUrl,
      hasOpenBar: candidate.hasOpenBar,
      openBarDescription: candidate.openBarDescription,
      openBarStartAt: candidate.openBarStartAt?.toISOString() ?? null,
      openBarEndAt: candidate.openBarEndAt?.toISOString() ?? null,
      organizer: candidate.organizer,
    },
    evidenceByField: Object.fromEntries(candidate.fields.map((field) => [field.fieldName, { value: field.value, status: field.status, confidence: field.confidence, evidence: field.evidence, method: field.extractionMethod }])),
    relevantSnippets: candidate.fields.map((field) => field.evidence).filter((value): value is string => Boolean(value)),
    sourceMetadata: { trustLevel: source?.agendaSource?.trustLevel ?? "SEARCH_RESULT", sourceRole: source?.sourceRole ?? null },
    canonicalUrl: candidate.canonicalUrl ?? source?.sourceUrl ?? "",
    sourceType: source?.agendaSource?.type ?? "UNKNOWN",
    firstCollection: { hash: candidate.firstNormalizedHash },
    secondCollection: candidate.secondNormalizedHash ? { hash: candidate.secondNormalizedHash, status: candidate.secondCheckStatus } : null,
    deterministicWarnings: [...jsonStringArray(candidate.warnings), ...jsonStringArray(candidate.criticalWarnings)],
  };
}

function jsonStringArray(value: Prisma.JsonValue | null): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function verificationInputHash(input: EventVerificationInput): string {
  return createHash("sha256").update(buildEventVerificationInput(input).text).digest("hex");
}
