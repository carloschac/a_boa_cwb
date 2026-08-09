import { createHash } from "node:crypto";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";
import type {
  SocialCarouselExtractionResult,
  SocialExtractedEvent,
  SocialSlideType,
} from "./contracts";

export function classifySocialSlideText(text: string): { type: SocialSlideType; confidence: number } {
  const normalized = normalizeEventTitle(text);
  const dates = text.match(/\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b/g) ?? [];
  const times = text.match(/\b\d{1,2}(?::\d{2})?\s*h?\b/gi) ?? [];
  if (dates.length >= 3) return { type: "WEEKLY_SCHEDULE", confidence: 90 };
  if (dates.length >= 1 && times.length >= 1) return { type: "EVENT_DETAIL", confidence: 80 };
  if (/agenda|programacao|evento/.test(normalized)) return { type: "MIXED", confidence: 55 };
  if (/endereco|horario|classificacao/.test(normalized)) return { type: "GENERAL_INFORMATION", confidence: 60 };
  return { type: "UNKNOWN", confidence: 20 };
}

export interface SocialTitleDecomposition {
  rawTitle: string;
  normalizedTitle: string;
  editionNumber: number | null;
  attractionCandidates: string[];
  status: "CONFIRMED" | "AMBIGUOUS";
  reason: string;
}

export interface SocialNormalizationContext {
  publishedAt?: Date | string | null;
  timezone?: string;
  referenceDates?: string[];
  maximumFutureDays?: number;
  maximumPastDays?: number;
}

export interface SocialDateNormalization {
  rawValue: string;
  normalizedValue: string | null;
  inferredYear: number | null;
  ambiguousYear: boolean;
  reason: string;
}

export function decomposeSocialEventTitle(rawTitle: string): SocialTitleDecomposition {
  const compact = rawTitle.trim().replace(/\s+/g, " ");
  const editionMatch = compact.match(/(?:^|\s)#\s*(\d{1,5})(?=\s|$|[-–—])/);
  const editionNumber = editionMatch ? Number(editionMatch[1]) : null;
  const withoutEdition = compact.replace(/(?:^|\s)#\s*\d{1,5}(?=\s|$|[-–—])/, " ").trim();
  const parts = withoutEdition.split(/\s+[-–—]\s+/).map((part) => part.trim()).filter(Boolean);
  const base = parts[0] ?? compact;
  const attractionCandidates = parts.slice(1).map(toDisplayText);
  const safe = Boolean(base) && parts.length <= 2;
  return {
    rawTitle,
    normalizedTitle: safe ? toDisplayText(base) : compact,
    editionNumber,
    attractionCandidates,
    status: safe ? "CONFIRMED" : "AMBIGUOUS",
    reason: [editionNumber !== null ? `edição #${editionNumber} separada` : null, attractionCandidates.length ? "sufixo após separador tratado como atração" : null]
      .filter(Boolean).join("; ") || "capitalização e espaços normalizados",
  };
}

function toDisplayText(value: string) {
  return value.toLocaleLowerCase("pt-BR").replace(/(^|[\s/])([\p{L}])/gu, (_match, prefix: string, letter: string) => `${prefix}${letter.toLocaleUpperCase("pt-BR")}`);
}

export function normalizeSocialDateValue(value: string | null, publishedAt: Date | null = null) {
  return normalizeSocialDateWithContext(value, { publishedAt }).normalizedValue;
}

export function normalizeSocialDateWithContext(value: string | null, context: SocialNormalizationContext = {}): SocialDateNormalization {
  const rawValue = value?.trim() ?? "";
  if (!rawValue) return { rawValue, normalizedValue: null, inferredYear: null, ambiguousYear: false, reason: "Data ausente" };
  const complete = parseCompleteSocialDate(rawValue);
  if (complete) return { rawValue, normalizedValue: formatDateParts(complete), inferredYear: null, ambiguousYear: false, reason: "Data completa normalizada para ISO" };
  const partial = parsePartialSocialDate(rawValue);
  if (!partial) return { rawValue, normalizedValue: null, inferredYear: null, ambiguousYear: false, reason: "Formato de data não reconhecido" };

  const timezone = context.timezone ?? "America/Sao_Paulo";
  const referenceDates = (context.referenceDates ?? []).map(parseCompleteSocialDate).filter((date): date is NonNullable<typeof date> => Boolean(date));
  const published = context.publishedAt ? new Date(context.publishedAt) : null;
  const publishedParts = published && !Number.isNaN(published.getTime())
    ? parseCompleteSocialDate(formatInTimeZone(published, timezone, "yyyy-MM-dd"))
    : null;
  const candidateYears = new Set<number>(referenceDates.map((date) => date.year));
  if (publishedParts) [publishedParts.year - 1, publishedParts.year, publishedParts.year + 1].forEach((year) => candidateYears.add(year));
  const candidates = [...candidateYears]
    .map((year) => validDateParts(year, partial.month, partial.day, false))
    .filter((date): date is NonNullable<typeof date> => Boolean(date))
    .filter((date) => isPlausiblePartialDate(date, publishedParts, referenceDates, context));
  if (candidates.length !== 1) {
    return {
      rawValue, normalizedValue: null, inferredYear: null, ambiguousYear: true,
      reason: candidates.length ? `Mais de um ano plausível: ${candidates.map((date) => date.year).join(", ")}` : "Nenhum ano inequívoco no contexto disponível",
    };
  }
  const resolved = candidates[0]!;
  return {
    rawValue, normalizedValue: formatDateParts(resolved), inferredYear: resolved.year, ambiguousYear: false,
    reason: publishedParts
      ? `Ano ${resolved.year} inferido pela data de publicação, timezone ${timezone} e janela plausível da agenda`
      : `Ano ${resolved.year} inferido por data completa do mesmo post`,
  };
}

export function normalizeSocialTimeValue(value: string | null) {
  const parsed = parseTime(value);
  return parsed ? `${String(parsed.hour).padStart(2, "0")}:${String(parsed.minute).padStart(2, "0")}` : null;
}

export function normalizeSocialExtractedEvent(event: SocialExtractedEvent, context: SocialNormalizationContext = {}): SocialExtractedEvent {
  const normalized = structuredClone(event);
  if (event.title.value) {
    const title = decomposeSocialEventTitle(event.title.value);
    normalized.title = {
      ...event.title,
      value: title.normalizedTitle,
      rawValue: event.title.rawValue ?? event.title.value,
      normalizedValue: title.normalizedTitle,
      normalizationReason: title.reason,
      status: title.status === "AMBIGUOUS" ? "AMBIGUOUS" : event.title.status,
      confidence: title.status === "AMBIGUOUS" ? Math.min(event.title.confidence, 70) : event.title.confidence,
    };
    if (title.editionNumber !== null) {
      normalized.editionNumber = {
        value: title.editionNumber, rawValue: title.editionNumber, normalizedValue: title.editionNumber,
        normalizationReason: "Número extraído deterministicamente do título bruto", status: "CONFIRMED",
        confidence: event.title.confidence, slideIndexes: event.title.slideIndexes, evidence: event.title.evidence,
      };
    }
    if (title.attractionCandidates.length) {
      const existing = normalized.performers.value ?? [];
      normalized.performers = {
        ...normalized.performers,
        value: uniqueText([...title.attractionCandidates, ...existing]),
        note: [normalized.performers.note, "Atração candidata separada deterministicamente do título bruto"].filter(Boolean).join("; "),
      };
    }
  }
  const normalizedDate = normalizeSocialDateWithContext(event.eventDate.value, context);
  if (event.eventDate.value !== null) {
    normalized.eventDate.rawValue = event.eventDate.rawValue ?? event.eventDate.value;
    normalized.eventDate.normalizedValue = normalizedDate.normalizedValue;
    normalized.eventDate.normalizationReason = normalizedDate.reason;
    normalized.eventDate.inferredYear = normalizedDate.inferredYear;
    if (normalizedDate.normalizedValue) {
      normalized.eventDate.value = normalizedDate.normalizedValue;
      if (normalizedDate.inferredYear !== null) {
        normalized.eventDate.status = "INFERRED";
        normalized.eventDate.confidence = Math.min(normalized.eventDate.confidence, 90);
      }
    } else if (normalizedDate.ambiguousYear) {
      normalized.eventDate.status = "YEAR_AMBIGUOUS";
      normalized.eventDate.confidence = Math.min(normalized.eventDate.confidence, 50);
    }
  }
  normalizeStringField(normalized.startTime, normalizeSocialTimeValue(event.startTime.value), "Horário normalizado para HH:mm");
  normalizeStringField(normalized.endTime, normalizeSocialTimeValue(event.endTime.value), "Horário normalizado para HH:mm");
  normalizeStringField(normalized.lastEntryTime, normalizeSocialTimeValue(event.lastEntryTime.value), "Horário normalizado para HH:mm");
  enforceOpenBarEvidence(normalized);
  enforceCurrencyEvidence(normalized);
  return normalized;
}

export function normalizeSocialExtraction(result: SocialCarouselExtractionResult, context: SocialNormalizationContext = {}): SocialCarouselExtractionResult {
  const completeDates = result.events.map((event) => event.eventDate.value).filter((value): value is string => Boolean(value && parseCompleteSocialDate(value)));
  const resolvedContext = { ...context, referenceDates: [...new Set([...(context.referenceDates ?? []), ...completeDates])] };
  return {
    ...result,
    events: result.events.map((event) => normalizeSocialExtractedEvent(
      enrichEventFromSlideText(event, result.slides),
      resolvedContext,
    )),
  };
}

function enrichEventFromSlideText(event: SocialExtractedEvent, slides: SocialCarouselExtractionResult["slides"]) {
  if (!event.title.value) return event;
  if (event.performers.normalizationReason === "Atração recuperada do bloco de detalhe associado ao título; título mantido separado") {
    return event;
  }
  const enriched = structuredClone(event);
  const relevantIndexes = new Set([
    ...event.title.slideIndexes,
    ...event.performers.slideIndexes,
  ]);
  const title = event.title.value.trim();
  const titlePattern = new RegExp(escapeRegExp(title).replace(/\s+/g, "\\s+"), "iu");
  for (const slide of slides) {
    if (relevantIndexes.size && !relevantIndexes.has(slide.index)) continue;
    const titleMatch = titlePattern.exec(slide.rawText);
    if (!titleMatch) continue;
    const afterTitle = slide.rawText.slice(titleMatch.index + titleMatch[0].length, titleMatch.index + titleMatch[0].length + 180);
    const detail = afterTitle.match(/(?:\s*\/\s*)?#\s*(\d{1,5})\s*[-–—]\s*([^/|;\n]+)/u);
    if (!detail) {
      const attractionFromNote = extractAttractionFromTitleNote(event.title.note);
      if (attractionFromNote && normalizeEventTitle(slide.rawText).includes(normalizeEventTitle(attractionFromNote))) {
        enrichPerformers(enriched, attractionFromNote, slide.index, event.performers.evidence);
        break;
      }
      continue;
    }
    const edition = Number(detail[1]);
    const attractionRaw = detail[2]?.trim();
    if (!Number.isFinite(edition) || !attractionRaw) continue;
    const attraction = toEditorialName(attractionRaw);
    enriched.editionNumber = {
      value: edition,
      rawValue: edition,
      normalizedValue: edition,
      normalizationReason: "Número de edição recuperado deterministicamente do texto bruto do slide",
      status: "CONFIRMED",
      confidence: Math.min(event.title.confidence, slide.confidence),
      slideIndexes: [slide.index],
      evidence: detail[0].trim(),
    };
    enrichPerformers(enriched, attraction, slide.index, [detail[0].trim(), enriched.performers.evidence].filter(Boolean).join(" | "));
    break;
  }
  return enriched;
}

function enrichPerformers(event: SocialExtractedEvent, attraction: string, slideIndex: number, evidence: string | null) {
  const originalPerformers = event.performers.value ?? [];
  const performers = uniqueText([toEditorialName(attraction), ...originalPerformers]);
  event.performers = {
    ...event.performers,
    value: performers,
    rawValue: originalPerformers,
    normalizedValue: performers,
    normalizationReason: "Atração recuperada do bloco de detalhe associado ao título; título mantido separado",
    note: [event.performers.note, "Primeira atração recuperada deterministicamente do texto bruto do slide"].filter(Boolean).join("; "),
    slideIndexes: [...new Set([...event.performers.slideIndexes, slideIndex])],
    evidence: evidence?.slice(0, 500) ?? event.performers.evidence,
  };
}

function extractAttractionFromTitleNote(note: string | null | undefined) {
  if (!note) return null;
  const match = note.match(/subt[ií]tulo\s+(.+?)\s+n[aã]o\s+incorporado/iu);
  return match?.[1]?.trim() ?? null;
}

function toEditorialName(value: string) {
  const titled = toDisplayText(value);
  return titled.replace(/\b(?:Da|Das|De|Do|Dos|E|In)\b/gu, (word) => word.toLocaleLowerCase("pt-BR"));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function enforceOpenBarEvidence(event: SocialExtractedEvent) {
  if (event.hasOpenBar.value !== true) return;
  const evidence = event.hasOpenBar.evidence ?? "";
  if (/(?:\bopen\s*bar\b|\bbarra\s+libre\b|\bbebidas?\s+liberadas?\b|\bconsumo\s+ilimitado\b)/iu.test(evidence)) return;
  event.hasOpenBar.rawValue = true;
  event.hasOpenBar.normalizedValue = null;
  event.hasOpenBar.value = null;
  event.hasOpenBar.status = "UNSUPPORTED_BY_EVIDENCE";
  event.hasOpenBar.confidence = Math.min(event.hasOpenBar.confidence, 20);
  event.hasOpenBar.normalizationReason = "Open bar rejeitado: evidência não afirma consumo ilimitado de forma inequívoca";
  event.warnings = [...new Set([...event.warnings, "Open bar retornado sem evidência explícita; valor editorial convertido para null"] )];
}

function enforceCurrencyEvidence(event: SocialExtractedEvent) {
  if (event.currency.value === null) return;
  const rawValue = event.currency.value;
  const evidence = event.currency.evidence ?? "";
  let normalized: string | null = null;
  if (/(?:\bBRL\b|R\$|\breais?\b)/iu.test(evidence)) normalized = "BRL";
  else if (/(?:\bUSD\b|\bUS\$|\bd[oó]lares?\b)/iu.test(evidence)) normalized = "USD";
  event.currency.rawValue = rawValue;
  event.currency.normalizedValue = normalized;
  event.currency.normalizationReason = normalized
    ? `Moeda ${normalized} confirmada por identificação explícita na evidência`
    : "Moeda rejeitada: símbolo $ isolado ou ausência de identificação inequívoca";
  if (normalized) {
    event.currency.value = normalized;
    return;
  }
  event.currency.value = null;
  event.currency.status = "AMBIGUOUS";
  event.currency.confidence = Math.min(event.currency.confidence, 40);
  event.warnings = [...new Set([...event.warnings, "Moeda retornada sem identificação inequívoca; valor editorial convertido para null"] )];
}

function normalizeStringField(field: SocialExtractedEvent["title"], normalized: string | null, reason: string) {
  if (field.value === null || normalized === null) return;
  field.rawValue = field.rawValue ?? field.value;
  field.normalizedValue = normalized;
  field.normalizationReason = reason;
  field.value = normalized;
}

function uniqueText(values: string[]) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = normalizeEventTitle(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type SocialMatchLevel = "CONFIRMED" | "PROBABLE" | "AMBIGUOUS" | "NONE";
export interface SocialEventMatch { score: number; level: SocialMatchLevel; reasons: string[] }

export function scoreSocialEventMatch(left: SocialExtractedEvent, right: SocialExtractedEvent): SocialEventMatch {
  let score = 0;
  const reasons: string[] = [];
  if (left.eventDate.value && left.eventDate.value === right.eventDate.value) { score += 45; reasons.push("data exata"); }
  if (sameNormalized(left.venueName.value, right.venueName.value)) { score += 10; reasons.push("estabelecimento"); }
  const titleSimilarity = tokenSimilarity(left.title.value, right.title.value);
  score += Math.round(titleSimilarity * 25);
  if (titleSimilarity > 0) reasons.push(`similaridade do título ${titleSimilarity.toFixed(2)}`);
  const leftEdition = left.editionNumber?.value;
  const rightEdition = right.editionNumber?.value;
  if (typeof leftEdition === "number" && typeof rightEdition === "number" && leftEdition === rightEdition) { score += 5; reasons.push("edição"); }
  const performerSimilarity = arraySimilarity(left.performers.value, right.performers.value);
  score += Math.round(performerSimilarity * 8);
  if (performerSimilarity > 0) reasons.push("atrações compartilhadas");
  if (left.startTime.value && left.startTime.value === right.startTime.value) { score += 4; reasons.push("início"); }
  if (left.endTime.value && left.endTime.value === right.endTime.value) { score += 3; reasons.push("fim"); }
  const hasSemanticAnchor = titleSimilarity >= 0.25 || performerSimilarity > 0 || reasons.includes("edição");
  const level: SocialMatchLevel = !hasSemanticAnchor && score >= 45
    ? "AMBIGUOUS"
    : score >= 75 ? "CONFIRMED" : score >= 60 ? "PROBABLE" : score >= 45 ? "AMBIGUOUS" : "NONE";
  return { score, level, reasons };
}

export function reconcileSocialExtraction(result: SocialCarouselExtractionResult, context: SocialNormalizationContext = {}): SocialCarouselExtractionResult {
  const normalized = normalizeSocialExtraction(result, context).events;
  const strongMatches = normalized.map((event, index) => normalized
    .map((candidate, candidateIndex) => candidateIndex === index ? null : ({ index: candidateIndex, ...scoreSocialEventMatch(event, candidate) }))
    .filter((match): match is NonNullable<typeof match> => Boolean(match && (match.level === "CONFIRMED" || match.level === "PROBABLE")))
    .sort((a, b) => b.score - a.score));
  const reconciled: SocialExtractedEvent[] = [];
  const consumed = new Set<number>();
  for (let index = 0; index < normalized.length; index++) {
    if (consumed.has(index)) continue;
    const event = normalized[index]!;
    const candidates = strongMatches[index]!;
    const best = candidates[0];
    const unique = best && (!candidates[1] || best.score - candidates[1].score >= 10);
    const reverse = best ? (strongMatches[best.index] ?? []) : [];
    const mutualUnique = unique && reverse.length === 1 && reverse[0]?.index === index;
    if (best && mutualUnique && !consumed.has(best.index)) {
      reconciled.push(mergeSocialEvents(event, normalized[best.index]!));
      consumed.add(index);
      consumed.add(best.index);
      continue;
    }
    const ambiguousScores = normalized
      .map((candidate, candidateIndex) => candidateIndex === index ? null : scoreSocialEventMatch(event, candidate))
      .filter((match): match is SocialEventMatch => Boolean(match && match.score >= 45));
    if (ambiguousScores.length) {
      const highest = Math.max(...ambiguousScores.map((match) => match.score));
      event.warnings = [...new Set([...event.warnings, `Associação ambígua; melhor pontuação ${highest}`])];
    }
    reconciled.push(event);
    consumed.add(index);
  }
  return { ...result, events: validateScheduleEvidence(reconciled) };
}

function mergeSocialEvents(left: SocialExtractedEvent, right: SocialExtractedEvent): SocialExtractedEvent {
  const merged = structuredClone(left);
  const keys = new Set([...Object.keys(left), ...Object.keys(right)] as Array<keyof SocialExtractedEvent>);
  for (const key of keys) {
    if (["temporaryId", "coverSlideIndex", "warnings"].includes(key)) continue;
    const a = left[key];
    const b = right[key];
    if (!isField(a) && isField(b)) { (merged as Record<string, unknown>)[key] = b; continue; }
    if (!isField(a) || !isField(b)) continue;
    if (a.value === null && b.value !== null) (merged as Record<string, unknown>)[key] = b;
    else if (a.value !== null && b.value !== null && JSON.stringify(a.value) !== JSON.stringify(b.value)) {
      (merged as Record<string, unknown>)[key] = {
        ...a, status: "CONFLICTED", confidence: Math.min(a.confidence, b.confidence, 85),
        slideIndexes: [...new Set([...a.slideIndexes, ...b.slideIndexes])],
        evidence: [a.evidence, b.evidence].filter(Boolean).join(" | ").slice(0, 500),
        note: "Valores divergentes preservados nas evidências",
      };
    } else if (b.confidence > a.confidence) (merged as Record<string, unknown>)[key] = b;
  }
  merged.coverSlideIndex = right.coverSlideIndex ?? left.coverSlideIndex;
  merged.warnings = [...new Set([...left.warnings, ...right.warnings])];
  return merged;
}

function validateScheduleEvidence(events: SocialExtractedEvent[]) {
  const repeated = new Map<string, number>();
  for (const event of events) {
    const pair = `${event.startTime.value ?? ""}|${event.endTime.value ?? ""}`;
    repeated.set(pair, (repeated.get(pair) ?? 0) + 1);
    for (const name of ["startTime", "endTime"] as const) {
      const field = event[name];
      if (!field.value) continue;
      if (!evidenceContainsTime(field.evidence, field.value)) {
        field.confidence = Math.min(field.confidence, 60);
        if (field.status === "CONFIRMED") field.status = "AMBIGUOUS";
        field.note = "Evidência individual não contém claramente o horário extraído";
      }
    }
  }
  for (const event of events) {
    const pair = `${event.startTime.value ?? ""}|${event.endTime.value ?? ""}`;
    if ((repeated.get(pair) ?? 0) >= 3 && (!event.startTime.evidence || !event.endTime.evidence)) {
      event.warnings = [...new Set([...event.warnings, "Possível propagação de horários entre linhas; revisar evidências individuais"] )];
    }
  }
  return events;
}

function evidenceContainsTime(evidence: string | null, expected: string) {
  if (!evidence) return false;
  const matches = evidence.match(/\b\d{1,2}(?::\d{2})?\s*h?\b/gi) ?? [];
  return matches.some((value) => normalizeSocialTimeValue(value) === expected);
}

function isField(value: unknown): value is { value: unknown; status: string; confidence: number; slideIndexes: number[]; evidence: string | null } {
  return Boolean(value && typeof value === "object" && "value" in value && "status" in value);
}

function sameNormalized(left: string | null, right: string | null) {
  return Boolean(left && right && normalizeEventTitle(left) === normalizeEventTitle(right));
}

function tokenSimilarity(left: string | null, right: string | null) {
  const a = new Set(normalizeEventTitle(left ?? "").split(" ").filter((token) => token.length > 1));
  const b = new Set(normalizeEventTitle(right ?? "").split(" ").filter((token) => token.length > 1));
  if (!a.size || !b.size) return 0;
  const intersection = [...a].filter((token) => b.has(token)).length;
  return intersection / new Set([...a, ...b]).size;
}

function arraySimilarity(left: string[] | null, right: string[] | null) {
  if (!left?.length || !right?.length) return 0;
  const a = new Set(left.map(normalizeEventTitle));
  const b = new Set(right.map(normalizeEventTitle));
  return [...a].filter((value) => b.has(value)).length / new Set([...a, ...b]).size;
}

export interface SocialIntegrityIssue { eventId: string; field: string; kind: "POSSIBLE_INVENTION" | "MISSING_EVIDENCE" | "POSSIBLE_PROPAGATION"; message: string }

export function assessSocialExtractionIntegrity(result: SocialCarouselExtractionResult): SocialIntegrityIssue[] {
  const issues: SocialIntegrityIssue[] = [];
  for (const event of result.events) {
    checkEvidence(issues, event, "ageRestriction", event.ageRestriction.value !== null, event.ageRestriction.evidence, event.ageRestriction.value === null ? null : String(event.ageRestriction.value));
    const currencyEvidence = normalizeEventTitle(event.currency.evidence ?? "");
    if (event.currency.value !== null && !/(brl|real|reais|r\$)/i.test(event.currency.evidence ?? "")) issues.push(issue(event, "currency", "POSSIBLE_INVENTION", "Moeda sem identificação explícita; símbolo $ isolado é insuficiente"));
    if (event.currency.value !== null && !currencyEvidence) issues.push(issue(event, "currency", "MISSING_EVIDENCE", "Moeda sem evidência"));
    if (event.ticketUrl.value !== null && !/https?:\/\//i.test(event.ticketUrl.evidence ?? "")) issues.push(issue(event, "ticketUrl", "POSSIBLE_INVENTION", "URL sem endereço explícito completo na evidência"));
    if (event.hasOpenBar.value === true && !/open\s*bar/i.test(event.hasOpenBar.evidence ?? "")) issues.push(issue(event, "hasOpenBar", "POSSIBLE_INVENTION", "Open bar sem afirmação explícita"));
    if (event.lastEntryTime.value !== null && event.lastEntryTime.status !== "INFERRED_FROM_EXPLICIT_RULE") checkEvidence(issues, event, "lastEntryTime", true, event.lastEntryTime.evidence, event.lastEntryTime.value);
    if (event.ticketPlatform.value !== null) checkEvidence(issues, event, "ticketPlatform", true, event.ticketPlatform.evidence, event.ticketPlatform.value);
  }
  const groups = new Map<string, SocialExtractedEvent[]>();
  for (const event of result.events) {
    const key = `${normalizeSocialTimeValue(event.startTime.value)}|${normalizeSocialTimeValue(event.endTime.value)}`;
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  for (const events of groups.values()) if (events.length >= 3) {
    for (const event of events) if (!event.startTime.evidence || !event.endTime.evidence) issues.push(issue(event, "schedule", "POSSIBLE_PROPAGATION", "Horário repetido sem evidência individual"));
  }
  return issues;
}

function checkEvidence(issues: SocialIntegrityIssue[], event: SocialExtractedEvent, field: string, present: boolean, evidence: string | null, expected: string | null) {
  if (!present) return;
  if (!evidence) issues.push(issue(event, field, "MISSING_EVIDENCE", "Campo preenchido sem evidência"));
  else if (expected && !normalizeEventTitle(evidence).includes(normalizeEventTitle(expected))) issues.push(issue(event, field, "POSSIBLE_INVENTION", "Valor não encontrado na evidência"));
}

function issue(event: SocialExtractedEvent, field: string, kind: SocialIntegrityIssue["kind"], message: string): SocialIntegrityIssue {
  return { eventId: event.temporaryId, field, kind, message };
}

export function estimateSocialManualCorrections(actual: SocialCarouselExtractionResult, expected: Array<{ title: string; date: string; start: string; end: string }>) {
  let corrections = 0;
  const reconciled = reconcileSocialExtraction(actual);
  for (const item of expected) {
    const date = normalizeSocialDateValue(item.date);
    const candidates = reconciled.events.filter((event) => event.eventDate.value === date);
    const best = candidates.map((event) => ({ event, similarity: tokenSimilarity(event.title.value, decomposeSocialEventTitle(item.title).normalizedTitle) })).sort((a, b) => b.similarity - a.similarity)[0];
    if (!best || best.similarity < 0.5) { corrections++; continue; }
    if (normalizeSocialTimeValue(best.event.startTime.value) !== normalizeSocialTimeValue(item.start)) corrections++;
    if (normalizeSocialTimeValue(best.event.endTime.value) !== normalizeSocialTimeValue(item.end)) corrections++;
  }
  corrections += assessSocialExtractionIntegrity(reconciled).filter((item) => item.kind === "POSSIBLE_INVENTION").length;
  return corrections;
}

export function normalizeSocialTimes(input: { eventDate: string | null; startTime: string | null; endTime: string | null; lastEntryTime: string | null; publishedAt: Date | null; timezone?: string }): { startAt: Date | null; endAt: Date | null; lastEntryAt: Date | null; ambiguousYear: boolean } {
  const timezone = input.timezone ?? "America/Sao_Paulo";
  const dateResult = normalizeSocialDateWithContext(input.eventDate, { publishedAt: input.publishedAt, timezone });
  const date = dateResult.normalizedValue ? parseCompleteSocialDate(dateResult.normalizedValue) : null;
  if (!date || !input.startTime) return { startAt: null, endAt: null, lastEntryAt: null, ambiguousYear: dateResult.ambiguousYear };
  const startParts = parseTime(input.startTime);
  if (!startParts) return { startAt: null, endAt: null, lastEntryAt: null, ambiguousYear: date.ambiguousYear };
  const startAt = zoned(date.year, date.month, date.day, startParts, timezone);
  return { startAt, endAt: buildLaterDate(date, input.endTime, startParts, timezone), lastEntryAt: buildLaterDate(date, input.lastEntryTime, startParts, timezone), ambiguousYear: date.ambiguousYear };
}

function parseCompleteSocialDate(value: string) {
  const iso = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return validDateParts(Number(iso[1]), Number(iso[2]), Number(iso[3]), false);
  const local = value.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (!local) return null;
  let year = Number(local[3]);
  if (year < 100) year += 2000;
  return validDateParts(year, Number(local[2]), Number(local[1]), false);
}

function parsePartialSocialDate(value: string) {
  const match = value.trim().match(/^(\d{1,2})[./-](\d{1,2})$/);
  return match ? { day: Number(match[1]), month: Number(match[2]) } : null;
}

function formatDateParts(date: { year: number; month: number; day: number }) {
  return `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

function isPlausiblePartialDate(
  candidate: { year: number; month: number; day: number },
  published: { year: number; month: number; day: number } | null,
  references: Array<{ year: number; month: number; day: number }>,
  context: SocialNormalizationContext,
) {
  const timestamp = Date.UTC(candidate.year, candidate.month - 1, candidate.day);
  if (published) {
    const publishedTimestamp = Date.UTC(published.year, published.month - 1, published.day);
    const difference = Math.round((timestamp - publishedTimestamp) / 86_400_000);
    if (difference >= -(context.maximumPastDays ?? 14) && difference <= (context.maximumFutureDays ?? 120)) return true;
  }
  return references.some((reference) => Math.abs(timestamp - Date.UTC(reference.year, reference.month - 1, reference.day)) <= (context.maximumFutureDays ?? 120) * 86_400_000);
}

function validDateParts(year: number, month: number, day: number, ambiguousYear: boolean) {
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return { day, month, year, ambiguousYear };
}

function parseTime(value: string | null) {
  if (!value) return null;
  const match = value.trim().match(/(?:^|\b)(\d{1,2})(?::(\d{2}))?\s*h?(?:\b|$)/i);
  if (!match) return null;
  const hour = Number(match[1]); const minute = Number(match[2] ?? 0);
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

function zoned(year: number, month: number, day: number, time: { hour: number; minute: number }, timezone: string) {
  return fromZonedTime(new Date(year, month - 1, day, time.hour, time.minute, 0, 0), timezone);
}

function buildLaterDate(date: { year: number; month: number; day: number }, value: string | null, start: { hour: number; minute: number }, timezone: string) {
  const time = parseTime(value);
  if (!time) return null;
  const afterMidnight = time.hour * 60 + time.minute <= start.hour * 60 + start.minute;
  return zoned(date.year, date.month, date.day + (afterMidnight ? 1 : 0), time, timezone);
}

export function deriveLastEntryFromClosingRule(input: { endAt: Date | null; closesMinutesBeforeEnd: number | null; conditionalRule?: string | null }) {
  if (!input.endAt || !input.closesMinutesBeforeEnd) return null;
  if (input.conditionalRule && /(?:lotação|lotacao|\bou\b)/iu.test(input.conditionalRule)) return null;
  return { value: new Date(input.endAt.getTime() - input.closesMinutesBeforeEnd * 60_000), status: "INFERRED_FROM_EXPLICIT_RULE" as const, evidence: `Regra explícita: portaria fecha ${input.closesMinutesBeforeEnd} minutos antes; encerramento ${input.endAt.toISOString()}` };
}

export function socialEventFingerprint(input: { profileHandle: string; title: string | null; startAt: Date | null }) {
  return createHash("sha256").update(`${normalizeEventTitle(input.profileHandle)}|${normalizeEventTitle(input.title ?? "")}|${input.startAt?.toISOString() ?? "unknown"}`).digest("hex");
}
