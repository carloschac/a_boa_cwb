import type { SocialModelTier } from "./routing";

export const DEFAULT_SOCIAL_MODEL_IDS = {
  HAIKU: "claude-haiku-4-5-20251001",
  SONNET: "claude-sonnet-5",
} as const;

export interface SocialModelPricing {
  modelId: string;
  inputUsdPerMillionTokens: number | null;
  outputUsdPerMillionTokens: number | null;
  source: string | null;
  effectiveDate: string | null;
}

export function socialModelId(tier: SocialModelTier, environment: Record<string, string | undefined> = process.env) {
  return tier === "HAIKU"
    ? environment.ANTHROPIC_HAIKU_MODEL?.trim() || DEFAULT_SOCIAL_MODEL_IDS.HAIKU
    : environment.ANTHROPIC_SONNET_MODEL?.trim() || DEFAULT_SOCIAL_MODEL_IDS.SONNET;
}

export function socialModelPricing(modelId: string, environment: Record<string, string | undefined> = process.env): SocialModelPricing | null {
  const haikuId = socialModelId("HAIKU", environment);
  const sonnetId = socialModelId("SONNET", environment);
  const prefix = modelId === haikuId ? "ANTHROPIC_HAIKU_45" : modelId === sonnetId ? "ANTHROPIC_SONNET" : null;
  if (!prefix) return null;
  return {
    modelId,
    inputUsdPerMillionTokens: positiveNumber(environment[`${prefix}_INPUT_USD_PER_MILLION_TOKENS`]),
    outputUsdPerMillionTokens: positiveNumber(environment[`${prefix}_OUTPUT_USD_PER_MILLION_TOKENS`]),
    source: environment.ANTHROPIC_PRICING_SOURCE_URL?.trim() || null,
    effectiveDate: environment.ANTHROPIC_PRICING_EFFECTIVE_DATE?.trim() || null,
  };
}

export function estimateSocialModelCost(modelId: string, inputTokens: number, outputTokens: number, environment: Record<string, string | undefined> = process.env) {
  const pricing = socialModelPricing(modelId, environment);
  if (!pricing || pricing.inputUsdPerMillionTokens === null || pricing.outputUsdPerMillionTokens === null) return null;
  return (inputTokens * pricing.inputUsdPerMillionTokens + outputTokens * pricing.outputUsdPerMillionTokens) / 1_000_000;
}

function positiveNumber(value: string | undefined) {
  if (!value?.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}
