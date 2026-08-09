import { z } from "zod";
import { EVENT_FIELD_NAMES } from "../domain/types";

const jsonValueSchema = z.union([z.string().max(2_000), z.number(), z.boolean(), z.null(), z.array(z.string().max(500)).max(50)]);

export const verifiedFieldSchema = z
  .object({
    status: z.enum(["CONFIRMED", "CONFLICT", "NOT_FOUND", "AMBIGUOUS"]),
    candidateValue: jsonValueSchema,
    sourceValue: jsonValueSchema,
    evidence: z.string().max(500).nullable(),
    explanation: z.string().min(1).max(800),
  })
  .strict();

const fieldShape = Object.fromEntries(EVENT_FIELD_NAMES.map((name) => [name, verifiedFieldSchema])) as Record<(typeof EVENT_FIELD_NAMES)[number], typeof verifiedFieldSchema>;

export const eventVerificationResultSchema = z
  .object({
    fields: z.object(fieldShape).strict(),
    criticalConflicts: z.array(z.string().max(500)).max(30),
    warnings: z.array(z.string().max(500)).max(50),
    summary: z.string().max(1_500),
    recommendation: z.enum(["KEEP_AS_DRAFT", "REQUIRES_MANUAL_REVIEW", "CORROBORATED"]),
  })
  .strict();

export type EventVerificationResult = z.infer<typeof eventVerificationResultSchema>;

export interface EventVerificationInput {
  candidate: Record<string, unknown>;
  evidenceByField: Record<string, unknown>;
  relevantSnippets: string[];
  sourceMetadata: Record<string, unknown>;
  canonicalUrl: string;
  sourceType: string;
  firstCollection: Record<string, unknown>;
  secondCollection: Record<string, unknown> | null;
  deterministicWarnings: string[];
}

export interface EventVerificationUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheCreationTokens: number | null;
  stopReason: string | null;
  requestId: string | null;
}

export interface EventVerificationResponse {
  result: EventVerificationResult;
  usage: EventVerificationUsage;
  model: string;
  effort: string;
}

export interface EventVerificationProvider {
  readonly name: string;
  verify(input: EventVerificationInput): Promise<EventVerificationResponse>;
}
