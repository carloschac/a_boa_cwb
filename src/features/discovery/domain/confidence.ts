import type { ExtractedField, EventFieldName, NormalizedEventCandidate } from "./types";

export const REQUIRED_AUTO_PUBLISH_FIELDS: EventFieldName[] = ["title", "venue", "startAt"];

export interface ConfidenceResult {
  overallConfidence: number;
  fullyVerified: boolean;
  blockers: string[];
}

export function calculateCandidateConfidence(input: {
  candidate: NormalizedEventCandidate;
  sourceTrustLevel: string;
  sourceAllowsAutoPublish: boolean;
  secondCheckMatched: boolean;
  duplicateUnresolved?: boolean;
  sourceReachable?: boolean;
}): ConfidenceResult {
  const blockers: string[] = [...input.candidate.criticalWarnings];
  const required = REQUIRED_AUTO_PUBLISH_FIELDS.map((name) => [name, input.candidate.fields[name]] as const);
  for (const [name, field] of required) {
    if (!field || field.value === null || field.status !== "CONFIRMED") blockers.push(`Campo obrigatório não confirmado: ${name}`);
  }
  const sourceCap = confidenceCap(input.sourceTrustLevel);
  const fieldConfidence = required.map(([, field]) => Math.min(field?.confidence ?? 0, sourceCap));
  const overallConfidence = fieldConfidence.length ? Math.min(...fieldConfidence) : 0;
  if (overallConfidence < 100) blockers.push("Campo obrigatório abaixo de 100");
  if (!input.secondCheckMatched) blockers.push("Segunda coleta não confirmada");
  if (input.duplicateUnresolved) blockers.push("Duplicidade não resolvida");
  if (input.sourceReachable === false) blockers.push("URL de origem inacessível");
  return { overallConfidence, fullyVerified: overallConfidence === 100 && blockers.length === 0, blockers: [...new Set(blockers)] };
}

export function confidenceCap(level: string): number {
  switch (level) {
    case "OFFICIAL_VENUE":
    case "OFFICIAL_ORGANIZER":
    case "AUTHORIZED_TICKETING":
      return 100;
    case "KNOWN_TICKETING":
      return 95;
    case "SOCIAL_OFFICIAL":
      return 85;
    case "AGGREGATOR":
      return 65;
    case "SEARCH_RESULT":
    default:
      return 35;
  }
}

export function fieldConfidence(field: ExtractedField | undefined, sourceTrustLevel: string): number {
  if (!field) return 0;
  if (field.status === "NOT_FOUND") return 0;
  if (field.status === "AMBIGUOUS" || field.status === "INFERRED") return Math.min(field.confidence, 40);
  if (field.status === "CONFLICTED") return 0;
  return Math.min(field.confidence, confidenceCap(sourceTrustLevel));
}
