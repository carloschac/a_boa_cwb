import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createHash } from "node:crypto";
import { eventVerificationResultSchema, type EventVerificationInput, type EventVerificationProvider, type EventVerificationResponse } from "./contracts";
import { buildEventVerificationInput } from "./input";
import { getAnthropicConfig, type AnthropicConfig } from "./config";
import { EVENT_VERIFICATION_SYSTEM_PROMPT } from "./prompts/event-verification-v1";
import { anthropicErrorStatus, isTransientAnthropicError } from "./errors";

if (typeof window !== "undefined") {
  throw new Error("AnthropicEventVerificationProvider é exclusivo do servidor");
}

export class AnthropicEventVerificationProvider implements EventVerificationProvider {
  readonly name = "ANTHROPIC";
  private readonly client: Anthropic;
  private readonly config: AnthropicConfig;

  constructor(options?: { config?: AnthropicConfig; client?: Anthropic }) {
    this.config = options?.config ?? getAnthropicConfig();
    this.client = options?.client ?? new Anthropic({ apiKey: this.config.apiKey, timeout: this.config.requestTimeoutMs, maxRetries: 0 });
  }

  async verify(input: EventVerificationInput): Promise<EventVerificationResponse> {
    const built = buildEventVerificationInput(input);
    let attempt = 0;
    while (true) {
      try {
        const response = await this.client.messages.parse({
          model: this.config.model,
          max_tokens: this.config.maxTokens,
          system: EVENT_VERIFICATION_SYSTEM_PROMPT,
          messages: [{ role: "user", content: built.text }],
          output_config: { effort: this.config.effort, format: zodOutputFormat(eventVerificationResultSchema) },
        });
        if (!response.parsed_output) throw new Error("A Anthropic não retornou saída estruturada");
        const result = eventVerificationResultSchema.parse(response.parsed_output);
        return {
          result,
          model: response.model,
          effort: this.config.effort,
          usage: {
            inputTokens: response.usage.input_tokens,
            outputTokens: response.usage.output_tokens,
            cacheReadTokens: response.usage.cache_read_input_tokens,
            cacheCreationTokens: response.usage.cache_creation_input_tokens,
            stopReason: response.stop_reason,
            requestId: response._request_id ?? null,
          },
        };
      } catch (error) {
        if (!isTransientAnthropicError(error) || attempt >= 2) throw sanitizeAnthropicError(error);
        const retryAfter = retryAfterMs(error);
        const delay = retryAfter ?? Math.min(4_000, 500 * 2 ** attempt) + Math.floor(Math.random() * 200);
        await new Promise((resolve) => setTimeout(resolve, delay));
        attempt++;
      }
    }
  }
}

export function promptHash(): string {
  return createHash("sha256").update(EVENT_VERIFICATION_SYSTEM_PROMPT).digest("hex");
}

function retryAfterMs(error: unknown): number | null {
  if (!error || typeof error !== "object" || !("headers" in error)) return null;
  const headers = (error as { headers?: Headers }).headers;
  const value = headers?.get?.("retry-after");
  if (!value) return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) ? seconds * 1_000 : null;
}
function sanitizeAnthropicError(error: unknown): Error {
  const status = anthropicErrorStatus(error);
  if (status === 401) return new Error("Anthropic recusou a credencial configurada");
  if (status === 403) return new Error("A conta Anthropic não possui permissão para esta operação");
  if (status === 404) return new Error("O modelo Anthropic configurado não está disponível para esta conta");
  if (status === 429) return new Error("Limite de requisições da Anthropic atingido");
  if (error instanceof Error && /schema|parse|structured/i.test(error.message)) return new Error("A resposta estruturada da Anthropic foi inválida");
  return new Error(status ? `Anthropic indisponível (HTTP ${status})` : "Anthropic indisponível");
}
