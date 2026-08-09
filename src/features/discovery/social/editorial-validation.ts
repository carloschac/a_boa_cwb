import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";
import type { SocialCarouselExtractionResult, SocialExtractedEvent } from "./contracts";
import type { SocialModelTier } from "./routing";

export type SocialWarningSeverity = "INFO" | "REVIEW" | "CRITICAL";
export interface SocialEditorialWarning {
  severity: SocialWarningSeverity;
  code: string;
  eventId: string | null;
  field: string | null;
  message: string;
}

export interface SocialReviewAssessment {
  status: "READY_FOR_REVIEW" | "REPROCESSING_RECOMMENDED";
  canBulkApprove: boolean;
  reprocessingRecommended: boolean;
  reasons: string[];
  warnings: SocialEditorialWarning[];
}

export function validateSocialExtractionEditorial(result: SocialCarouselExtractionResult) {
  const normalized = structuredClone(result);
  const warnings: SocialEditorialWarning[] = [];
  const promotions: string[] = [];
  const entryPolicy = findEntryPolicy(normalized.generalInformation);
  for (const event of normalized.events) {
    recoverEndTimeFromInterval(event, warnings);
    validateLastEntry(event, warnings, entryPolicy);
    validateTicketUrl(event, warnings);
    validateAge(event, warnings);
    normalizePromotion(event, promotions, warnings);
    validateRequiredTemporalFields(event, warnings);
  }
  detectPropagation(normalized.events, warnings);
  if (promotions.length) {
    const existing = typeof normalized.generalInformation.promotionDescription === "string"
      ? normalized.generalInformation.promotionDescription
      : null;
    normalized.generalInformation.promotionDescription = [...new Set([existing, ...promotions].filter((value): value is string => Boolean(value)))].join(" | ");
  }
  for (const item of warnings) {
    if (!item.eventId) continue;
    const event = normalized.events.find((candidate) => candidate.temporaryId === item.eventId);
    if (event) event.warnings = [...new Set([...event.warnings, `[${item.severity}:${item.code}] ${item.message}`])];
  }
  normalized.warnings = [...new Set([...normalized.warnings, ...warnings.map((item) => `[${item.severity}:${item.code}] ${item.message}`)])];
  return { result: normalized, warnings };
}

export function assessSocialReview(input: { result: SocialCarouselExtractionResult; warnings: SocialEditorialWarning[]; modelTier: SocialModelTier }): SocialReviewAssessment {
  const reasons = new Set<string>();
  const critical = input.warnings.filter((item) => item.severity === "CRITICAL");
  if (input.modelTier === "HAIKU" && input.result.events.length > 1) reasons.add("Haiku encontrou mais de um evento");
  for (const item of critical) reasons.add(item.message);
  for (const event of input.result.events) {
    if ([event.startTime.status, event.endTime.status].some((status) => status === "INFERRED")) reasons.add("Horário temporal marcado como inferido");
    if (event.title.status === "AMBIGUOUS") reasons.add("Título e atrações exigem decomposição manual");
    if (Math.min(event.title.confidence, event.eventDate.confidence, event.startTime.confidence) < 70) reasons.add("Confiança de campo obrigatório abaixo de 70%");
  }
  const reprocessingRecommended = input.modelTier === "HAIKU" && reasons.size > 0;
  return { status: reprocessingRecommended ? "REPROCESSING_RECOMMENDED" : "READY_FOR_REVIEW", canBulkApprove: critical.length === 0, reprocessingRecommended, reasons: [...reasons], warnings: input.warnings };
}

function recoverEndTimeFromInterval(event: SocialExtractedEvent, warnings: SocialEditorialWarning[]) {
  if (event.endTime.value !== null) return;
  const evidence = [event.startTime.evidence, event.endTime.evidence, event.lastEntryTime.evidence].filter(Boolean).join(" | ");
  const interval = parseTimeInterval(evidence);
  if (!interval) return;
  event.endTime.rawValue = event.endTime.value;
  event.endTime.value = interval.end;
  event.endTime.normalizedValue = interval.end;
  event.endTime.normalizationReason = `Encerramento recuperado deterministicamente do intervalo ${interval.raw}; quando anterior ou igual ao início, ocorre no dia seguinte`;
  event.endTime.status = "INFERRED_FROM_EXPLICIT_RULE";
  event.endTime.confidence = Math.min(event.startTime.confidence || 100, 95);
  event.endTime.evidence = interval.raw;
  event.endTime.slideIndexes = [...new Set([...event.endTime.slideIndexes, ...event.startTime.slideIndexes, ...event.lastEntryTime.slideIndexes])];
  warnings.push(warning("INFO", "END_TIME_RECOVERED", event, "endTime", "Encerramento recuperado de intervalo explícito"));
}

function validateLastEntry(event: SocialExtractedEvent, warnings: SocialEditorialWarning[], entryPolicy: string | null) {
  if (event.lastEntryTime.value === null) return;
  const evidence = event.lastEntryTime.evidence ?? "";
  if (isConditionalEntryRule(`${evidence} ${entryPolicy ?? ""}`)) {
    rejectLastEntry(event, "Última entrada exata rejeitada: a regra também depende da lotação");
    if (!warnings.some((item) => item.code === "CONDITIONAL_LAST_ENTRY_NOT_NORMALIZED")) {
      warnings.push(warning("INFO", "CONDITIONAL_LAST_ENTRY_NOT_NORMALIZED", event, "lastEntryTime", "Regra condicional de portaria preservada sem derivar horário exato"));
    }
    return;
  }
  if (/(?:última\s+entrada|ultima\s+entrada|entrada\s+(?:permitida\s+)?at[eé]|portaria\s+fecha|last\s+entry)/iu.test(evidence)) return;
  rejectLastEntry(event, "Última entrada rejeitada: evidência não contém rótulo temporal inequívoco");
  warnings.push(warning("CRITICAL", "UNSUPPORTED_LAST_ENTRY", event, "lastEntryTime", "Última entrada removida por falta de evidência inequívoca"));
}

function rejectLastEntry(event: SocialExtractedEvent, reason: string) {
  const raw = event.lastEntryTime.value;
  event.lastEntryTime.rawValue = raw;
  event.lastEntryTime.normalizedValue = null;
  event.lastEntryTime.value = null;
  event.lastEntryTime.status = "UNSUPPORTED_BY_EVIDENCE";
  event.lastEntryTime.confidence = Math.min(event.lastEntryTime.confidence, 20);
  event.lastEntryTime.normalizationReason = reason;
}

function isConditionalEntryRule(value: string) {
  const normalized = normalizeEventTitle(value);
  return /lotacao/.test(normalized) && /(?:\bou\b|antes do horario de encerramento)/.test(normalized);
}

function findEntryPolicy(generalInformation: Record<string, unknown>) {
  for (const [key, value] of Object.entries(generalInformation)) {
    if (typeof value !== "string") continue;
    const normalizedKey = normalizeEventTitle(key);
    if (/(?:portaria|entrada|politica)/.test(normalizedKey) && /(?:portaria|lotacao|antes do horario de encerramento)/.test(normalizeEventTitle(value))) return value;
  }
  return null;
}

function validateTicketUrl(event: SocialExtractedEvent, warnings: SocialEditorialWarning[]) {
  if (event.ticketUrl.value === null) return;
  const raw = event.ticketUrl.value;
  let valid = false;
  try { const url = new URL(raw); valid = url.protocol === "https:" || url.protocol === "http:"; } catch { valid = false; }
  if (valid) return;
  event.ticketUrl.rawValue = raw;
  event.ticketUrl.normalizedValue = null;
  event.ticketUrl.value = null;
  event.ticketUrl.status = "UNSUPPORTED_BY_EVIDENCE";
  event.ticketUrl.confidence = Math.min(event.ticketUrl.confidence, 20);
  event.ticketUrl.normalizationReason = "Ticket URL rejeitada: informe URL HTTP ou HTTPS completa";
  if (/^@[\w.]+$/u.test(raw) && event.ticketReference.value === null) {
    event.ticketReference.value = raw;
    event.ticketReference.rawValue = raw;
    event.ticketReference.normalizedValue = raw;
    event.ticketReference.status = "INFERRED";
    event.ticketReference.confidence = Math.min(event.ticketUrl.confidence || 50, 50);
    event.ticketReference.evidence = event.ticketUrl.evidence;
    event.ticketReference.slideIndexes = event.ticketUrl.slideIndexes;
    event.ticketReference.normalizationReason = "Handle inválido como URL preservado como possível perfil social";
  }
  warnings.push(warning("CRITICAL", "INVALID_TICKET_URL", event, "ticketUrl", "Referência de ingresso não é uma URL HTTP/HTTPS completa"));
}

function validateAge(event: SocialExtractedEvent, warnings: SocialEditorialWarning[]) {
  if (event.ageRestriction.value === null) return;
  const evidence = event.ageRestriction.evidence ?? "";
  if (/(?:\b\d{1,2}\s*\+\b|maiores?\s+de\s+\d{1,2}|classifica(?:ção|cao)\s*\d{1,2}|\b\d{1,2}\s*anos\b)/iu.test(evidence)) return;
  const raw = event.ageRestriction.value;
  event.ageRestriction.rawValue = raw;
  event.ageRestriction.normalizedValue = null;
  event.ageRestriction.value = null;
  event.ageRestriction.status = "UNSUPPORTED_BY_EVIDENCE";
  event.ageRestriction.confidence = Math.min(event.ageRestriction.confidence, 20);
  event.ageRestriction.normalizationReason = "Idade rejeitada: número sem contexto explícito de classificação etária";
  warnings.push(warning("REVIEW", "UNSUPPORTED_AGE", event, "ageRestriction", "Idade removida por falta de evidência explícita"));
}

function normalizePromotion(event: SocialExtractedEvent, promotions: string[], warnings: SocialEditorialWarning[]) {
  const description = event.openBarDescription.value;
  if (!description) return;
  const isLimitedPromotion = /(?:double\s+chopp|chopp\s+em\s+dobro|dois\s+por\s+um|2\s*por\s*1|promo(?:ção|cao)|desconto|rodada|happy\s+hour)/iu.test(description);
  if (!isLimitedPromotion) return;
  promotions.push(description);
  event.openBarDescription.rawValue = description;
  event.openBarDescription.normalizedValue = null;
  event.openBarDescription.value = null;
  event.openBarDescription.status = "UNSUPPORTED_BY_EVIDENCE";
  event.openBarDescription.confidence = Math.min(event.openBarDescription.confidence, 20);
  event.openBarDescription.normalizationReason = "Promoção de bebida movida para promotionDescription; não caracteriza open bar";
  warnings.push(warning("INFO", "PROMOTION_NOT_OPEN_BAR", event, "openBarDescription", "Promoção movida de open bar para promoção geral"));
}

function validateRequiredTemporalFields(event: SocialExtractedEvent, warnings: SocialEditorialWarning[]) {
  if (!event.eventDate.value) warnings.push(warning("CRITICAL", "MISSING_EVENT_DATE", event, "eventDate", "Data do evento ausente"));
  if (!event.startTime.value) warnings.push(warning("CRITICAL", "MISSING_START_TIME", event, "startTime", "Horário inicial ausente"));
  if (!event.endTime.value) warnings.push(warning("CRITICAL", "MISSING_END_TIME", event, "endTime", "Horário de encerramento ausente"));
  if (event.startTime.status === "INFERRED") warnings.push(warning("REVIEW", "INFERRED_START_TIME", event, "startTime", "Horário inicial inferido em vez de lido individualmente"));
}

function detectPropagation(events: SocialExtractedEvent[], warnings: SocialEditorialWarning[]) {
  const fields = ["startTime", "endTime", "lastEntryTime", "ageRestriction", "minimumPrice", "maximumPrice", "ticketPlatform"] as const;
  for (const fieldName of fields) {
    const groups = new Map<string, SocialExtractedEvent[]>();
    for (const event of events) {
      const field = event[fieldName];
      if (field.value === null) continue;
      const key = JSON.stringify(field.value);
      groups.set(key, [...(groups.get(key) ?? []), event]);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      for (const event of group) {
        if (!hasPropagationEvidence(event, events, fieldName)) continue;
        const severity: SocialWarningSeverity = ["startTime", "endTime", "lastEntryTime"].includes(fieldName) ? "CRITICAL" : "REVIEW";
        warnings.push(warning(severity, "POSSIBLE_FIELD_PROPAGATION", event, fieldName, `Possível propagação de ${fieldName}: a evidência não sustenta este evento individualmente`));
      }
    }
  }
}

function hasPropagationEvidence(event: SocialExtractedEvent, events: SocialExtractedEvent[], fieldName: "startTime" | "endTime" | "lastEntryTime" | "ageRestriction" | "minimumPrice" | "maximumPrice" | "ticketPlatform") {
  const field = event[fieldName];
  const evidence = field.evidence?.trim() ?? "";
  if (!evidence) return true;
  const normalizedEvidence = normalizeEventTitle(evidence);
  const ownTitle = normalizeEventTitle(event.title.value ?? "");
  const referencesOtherEvent = events.some((candidate) => candidate.temporaryId !== event.temporaryId && candidate.title.value && normalizedEvidence.includes(normalizeEventTitle(candidate.title.value)));
  if (referencesOtherEvent && (!ownTitle || !normalizedEvidence.includes(ownTitle))) return true;
  if (fieldName === "ageRestriction" && isExplicitGlobalAgeRule(evidence, field.note)) return false;
  if ((fieldName === "minimumPrice" || fieldName === "maximumPrice") && evidenceContainsNumber(evidence, field.value as number)) return false;
  if ((fieldName === "startTime" || fieldName === "endTime" || fieldName === "lastEntryTime") && evidenceContainsTime(evidence, String(field.value))) return false;
  if (fieldName === "ticketPlatform" && normalizeEventTitle(evidence).includes(normalizeEventTitle(String(field.value)))) return false;
  return field.status === "INFERRED" || field.status === "AMBIGUOUS";
}

function isExplicitGlobalAgeRule(evidence: string, note: string | null | undefined) {
  const combined = normalizeEventTitle(`${evidence} ${note ?? ""}`);
  return /(?:entrada para )?maiores? de \d{1,2} anos?/.test(combined) || /regra geral/.test(combined);
}

function evidenceContainsNumber(evidence: string, value: number) {
  const escaped = String(value).replace(".", "[.,]");
  return new RegExp(`(?:^|\\D)${escaped}(?:[.,]00)?(?:\\D|$)`, "u").test(evidence);
}

function evidenceContainsTime(evidence: string, expected: string) {
  const [hour, minute = "00"] = expected.split(":");
  const pattern = new RegExp(`(?:^|\\D)0?${Number(hour)}(?::${minute})?\\s*h?(?:\\D|$)`, "iu");
  return pattern.test(evidence);
}

function parseTimeInterval(value: string) {
  const match = value.match(/(\d{1,2})(?::(\d{2}))?\s*h?\s*(?:[-–—>~]|à?s|at[eé])\s*(\d{1,2})(?::(\d{2}))?\s*h?/iu);
  if (!match) return null;
  const start = time(Number(match[1]), Number(match[2] ?? 0));
  const end = time(Number(match[3]), Number(match[4] ?? 0));
  return start && end ? { start, end, raw: match[0] } : null;
}

function time(hour: number, minute: number) { return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` : null; }
function warning(severity: SocialWarningSeverity, code: string, event: SocialExtractedEvent, field: string, message: string): SocialEditorialWarning { return { severity, code, eventId: event.temporaryId, field, message }; }
