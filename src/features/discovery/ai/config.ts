import { z } from "zod";

export const DEFAULT_ANTHROPIC_REQUEST_TIMEOUT_MS = 120_000;

const anthropicConfigSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  ANTHROPIC_MODEL: z.string().min(1).default("claude-sonnet-5"),
  ANTHROPIC_EFFORT: z.enum(["low", "medium", "high", "xhigh", "max"]).default("medium"),
  ANTHROPIC_MAX_TOKENS: z.coerce.number().int().min(256).max(64_000).default(4096),
  ANTHROPIC_MAX_VERIFICATIONS_PER_RUN: z.coerce.number().int().min(1).max(100).default(10),
  ANTHROPIC_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(DEFAULT_ANTHROPIC_REQUEST_TIMEOUT_MS),
});

export type AnthropicConfig = {
  apiKey: string;
  model: string;
  effort: "low" | "medium" | "high" | "xhigh" | "max";
  maxTokens: number;
  maxVerificationsPerRun: number;
  requestTimeoutMs: number;
};

export function getAnthropicConfig(environment: Record<string, string | undefined> = process.env): AnthropicConfig {
  const value = anthropicConfigSchema.parse(environment);
  return {
    apiKey: value.ANTHROPIC_API_KEY,
    model: value.ANTHROPIC_MODEL,
    effort: value.ANTHROPIC_EFFORT,
    maxTokens: value.ANTHROPIC_MAX_TOKENS,
    maxVerificationsPerRun: value.ANTHROPIC_MAX_VERIFICATIONS_PER_RUN,
    requestTimeoutMs: value.ANTHROPIC_REQUEST_TIMEOUT_MS,
  };
}

export function isAnthropicConfigured(environment: Record<string, string | undefined> = process.env): boolean {
  return Boolean(environment.ANTHROPIC_API_KEY?.trim());
}
