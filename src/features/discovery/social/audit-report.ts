import type { SocialCarouselExtractionResult, SocialExtractedEvent } from "./contracts";
import { scoreSocialEventMatch } from "./domain";

const auditedFields = [
  "title", "eventDate", "startTime", "endTime", "performers", "editionNumber",
  "venueName", "address", "currency", "ticketPlatform", "hasOpenBar",
] as const;

export function buildSocialExtractionAuditReport(result: SocialCarouselExtractionResult) {
  return {
    events: result.events.map((event) => ({
      temporaryId: event.temporaryId,
      coverSlideIndex: event.coverSlideIndex,
      fields: Object.fromEntries(auditedFields.map((name) => [name, auditField(event[name])])),
      promotion: sanitizeAuditValue(result.generalInformation.promotionDescription ?? result.generalInformation.promotion ?? null),
      warnings: sanitizeAuditArray(event.warnings),
    })),
    warnings: sanitizeAuditArray(result.warnings),
  };
}

export function buildSocialReconciliationAuditReport(result: SocialCarouselExtractionResult) {
  return result.events.map((event, eventIndex) => {
    const candidates = result.events
      .map((candidate, candidateIndex) => candidateIndex === eventIndex ? null : ({
        temporaryId: candidate.temporaryId,
        ...scoreSocialEventMatch(event, candidate),
      }))
      .filter((candidate): candidate is NonNullable<typeof candidate> => Boolean(candidate))
      .sort((left, right) => right.score - left.score);
    const best = candidates[0] ?? null;
    const second = candidates[1] ?? null;
    const uniquelyStrong = Boolean(
      best && (best.level === "CONFIRMED" || best.level === "PROBABLE") &&
      (!second || best.score - second.score >= 10),
    );
    return {
      temporaryId: event.temporaryId,
      chosenCandidate: uniquelyStrong ? best?.temporaryId ?? null : null,
      score: best?.score ?? null,
      level: best?.level ?? "NONE",
      reasons: best?.reasons ?? [],
      ambiguous: Boolean(best && !uniquelyStrong && best.score >= 45),
      candidates,
    };
  });
}

function auditField(field: SocialExtractedEvent[keyof SocialExtractedEvent]) {
  if (!field || typeof field !== "object" || !("value" in field)) return null;
  return {
    rawValue: sanitizeAuditValue(field.rawValue ?? field.value),
    normalizedValue: sanitizeAuditValue(field.normalizedValue ?? field.value),
    editorialValue: sanitizeAuditValue(field.value),
    inferredYear: field.inferredYear ?? null,
    normalizationReason: sanitizeAuditText(field.normalizationReason ?? ""),
    evidence: sanitizeAuditText(field.evidence ?? ""),
    slideIndexes: field.slideIndexes,
    confidence: field.confidence,
    status: field.status,
  };
}

export function sanitizeAuditValue(value: unknown): unknown {
  if (typeof value === "string") return sanitizeAuditText(value);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (Array.isArray(value)) return value.map(sanitizeAuditValue);
  if (value && typeof value === "object" && "toJSON" in value && typeof value.toJSON === "function") {
    const serialized = value.toJSON();
    if (serialized === null || typeof serialized !== "object") return sanitizeAuditValue(serialized);
  }
  if (value && typeof value === "object") return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      isSensitiveAuditKey(key) ? "[REDACTED]" : sanitizeAuditValue(item),
    ]),
  );
  return value;
}

export function sanitizeAuditText(value: string, maximumLength = 500) {
  return value
    .replace(/sk-ant-[A-Za-z0-9_-]+/g, "[REDACTED_API_KEY]")
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[REDACTED_CONNECTION_STRING]")
    .replace(/data:image\/[^;]+;base64,[A-Za-z0-9+/=]+/gi, "[REDACTED_IMAGE]")
    .replace(/(?:authorization|cookie|password|api[_-]?key|session[_-]?token|secret)\s*[:=]\s*[^\s,;}]+/gi, "[REDACTED_CREDENTIAL]")
    .replace(/bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
    .slice(0, maximumLength);
}

function isSensitiveAuditKey(key: string) {
  return /(?:api.?key|authorization|cookie|password|secret|session.?token|connection.?string|database.?url|base64)/i.test(key);
}

export function sanitizeAuditArray<T>(values: T[], maximumItemLength = 500) {
  return values.map((value) => typeof value === "string"
    ? sanitizeAuditText(value, maximumItemLength)
    : sanitizeAuditValue(value));
}
