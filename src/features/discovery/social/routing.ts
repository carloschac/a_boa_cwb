import { z } from "zod";

export const socialAnalysisModeSchema = z.enum(["AUTO", "SINGLE_EVENT", "MULTI_EVENT_SCHEDULE"]);
export const socialModelTierSchema = z.enum(["HAIKU", "SONNET"]);
export type SocialAnalysisMode = z.infer<typeof socialAnalysisModeSchema>;
export type SocialModelTier = z.infer<typeof socialModelTierSchema>;

export interface SocialRoutingInput { mode: SocialAnalysisMode; texts?: Array<string | null | undefined>; expectedEventCount?: number | null; detectedEventBlockCount?: number | null; }
export interface SocialRoutingDecision { mode: SocialAnalysisMode; tier: SocialModelTier; reason: string; signals: { distinctDates: number; weekdays: number; scheduleTerms: string[]; expectedEventCount: number | null; detectedEventBlockCount: number | null }; externalCallsEstimated: 1; automaticFallback: false; }

export function selectSocialModel(input: SocialRoutingInput): SocialRoutingDecision {
  const combined = (input.texts ?? []).filter((text): text is string => Boolean(text)).join("\n");
  const normalized = combined.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const dates = new Set(combined.match(/\b(?:\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?|\d{4}-\d{2}-\d{2})\b/g) ?? []);
  const weekdayMatches = normalized.match(/\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/g) ?? [];
  const scheduleTerms = ["agenda", "programacao", "semana", "semanal"].filter((term) => normalized.includes(term));
  const signals = { distinctDates: dates.size, weekdays: new Set(weekdayMatches).size, scheduleTerms, expectedEventCount: input.expectedEventCount ?? null, detectedEventBlockCount: input.detectedEventBlockCount ?? null };
  if (input.mode === "SINGLE_EVENT") return decision(input.mode, "HAIKU", "Evento único declarado pelo administrador", signals);
  if (input.mode === "MULTI_EVENT_SCHEDULE") return decision(input.mode, "SONNET", "Agenda múltipla declarada pelo administrador", signals);
  const isComplex = dates.size > 1 || signals.weekdays > 1 || scheduleTerms.length > 0 || (input.expectedEventCount ?? 0) > 1 || (input.detectedEventBlockCount ?? 0) > 1;
  if (isComplex) return decision(input.mode, "SONNET", "Sinais determinísticos indicam agenda ou múltiplos eventos", signals);
  const isClearlySingle = input.expectedEventCount === 1 || (dates.size === 1 && signals.weekdays <= 1 && !scheduleTerms.length && (input.detectedEventBlockCount ?? 1) <= 1);
  if (isClearlySingle) return decision(input.mode, "HAIKU", "Sinais determinísticos indicam um único evento", signals);
  return decision(input.mode, "SONNET", "Classificação automática incerta; Sonnet selecionado por segurança editorial", signals);
}

function decision(mode: SocialAnalysisMode, tier: SocialModelTier, reason: string, signals: SocialRoutingDecision["signals"]): SocialRoutingDecision { return { mode, tier, reason, signals, externalCallsEstimated: 1, automaticFallback: false }; }
