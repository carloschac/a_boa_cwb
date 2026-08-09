import { z } from "zod";
import type { NormalizedEventCandidate } from "./types";

export interface DiscoveryWindow {
  now: Date;
  pastDays: number;
  futureDays: number;
}

export function validateCandidateDates(
  candidate: NormalizedEventCandidate,
  window: DiscoveryWindow,
): { warnings: string[]; criticalWarnings: string[] } {
  const warnings: string[] = [];
  const criticalWarnings: string[] = [];
  if (!candidate.startAt) return { warnings, criticalWarnings: ["Abertura ausente"] };
  const start = new Date(candidate.startAt);
  if (Number.isNaN(start.getTime())) return { warnings, criticalWarnings: ["Data de abertura inválida"] };
  if (start.getUTCFullYear() >= 2200 || start.getUTCFullYear() < 2000) criticalWarnings.push("Ano anômalo");
  const minimum = new Date(window.now.getTime() - window.pastDays * 86_400_000);
  const maximum = new Date(window.now.getTime() + window.futureDays * 86_400_000);
  if (start < minimum) warnings.push("Evento fora da janela passada");
  if (start > maximum) warnings.push("Evento além da janela de descoberta");
  const end = parseOptional(candidate.endAt);
  const lastEntry = parseOptional(candidate.lastEntryAt);
  const openStart = parseOptional(candidate.openBarStartAt);
  const openEnd = parseOptional(candidate.openBarEndAt);
  if (end && end <= start) criticalWarnings.push("Encerramento anterior ou igual à abertura");
  if (lastEntry && (lastEntry <= start || (end && lastEntry > end))) criticalWarnings.push("Limite de entrada fora da janela do evento");
  if (openStart && (openStart < start || (end && openStart > end))) criticalWarnings.push("Início do open bar fora da janela do evento");
  if (openEnd && (openEnd < start || (end && openEnd > end))) criticalWarnings.push("Fim do open bar fora da janela do evento");
  if (openStart && openEnd && openStart >= openEnd) criticalWarnings.push("Intervalo de open bar inválido");
  return { warnings, criticalWarnings };
}

export const discoverySettingsInputSchema = z
  .object({
    publicationMode: z.enum(["ALL_AS_DRAFT", "AUTO_PUBLISH_FULLY_VERIFIED"]),
    aiVerificationMode: z.enum(["OFF", "MANUAL", "VERIFY_NON_FULLY_VERIFIED", "REQUIRED_FOR_AUTO_PUBLISH"]),
    minimumSecondCheckDelayMs: z.coerce.number().int().min(0).max(86_400_000),
    pastWindowDays: z.coerce.number().int().min(0).max(30),
    futureWindowDays: z.coerce.number().int().min(1).max(365),
    maxPagesPerRun: z.coerce.number().int().min(1).max(100),
    maxPagesPerDomain: z.coerce.number().int().min(1).max(20),
    confirmation: z.string().optional(),
  })
  .superRefine((value, context) => {
    if (value.publicationMode === "AUTO_PUBLISH_FULLY_VERIFIED" && value.confirmation !== "CONFIRMAR") {
      context.addIssue({ code: "custom", path: ["confirmation"], message: "Digite CONFIRMAR para habilitar publicação automática" });
    }
  });

function parseOptional(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
