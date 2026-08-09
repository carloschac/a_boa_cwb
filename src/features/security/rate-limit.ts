import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { headers } from "next/headers";
import { logSecurityEvent } from "./monitor";

export type RateLimitScope =
  | "auth"
  | "external-click"
  | "group-action"
  | "group-join"
  | "health"
  | "public-session";

const policies: Record<RateLimitScope, { requests: number; window: `${number} ${"s" | "m" | "h"}` }> = {
  auth: { requests: 30, window: "1 m" },
  "external-click": { requests: 60, window: "1 m" },
  "group-action": { requests: 30, window: "1 m" },
  "group-join": { requests: 10, window: "10 m" },
  health: { requests: 30, window: "1 m" },
  "public-session": { requests: 120, window: "1 m" },
};

const configured = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
);
const redis = configured ? Redis.fromEnv() : null;
const limiters = new Map<RateLimitScope, Ratelimit>();
const localWindows = new Map<string, { count: number; resetAt: number }>();

export class RateLimitExceededError extends Error {
  constructor(public readonly reset: number) {
    super("Muitas ações. Aguarde um instante.");
  }
}

function getLimiter(scope: RateLimitScope) {
  if (!redis) return null;
  const existing = limiters.get(scope);
  if (existing) return existing;
  const policy = policies[scope];
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(policy.requests, policy.window),
    analytics: true,
    prefix: `a-boa-cwb:${scope}`,
    timeout: 1500,
  });
  limiters.set(scope, limiter);
  return limiter;
}

function localLimit(scope: RateLimitScope, identifier: string, now: number) {
  const policy = policies[scope];
  const unit = policy.window.endsWith("m")
    ? 60_000
    : policy.window.endsWith("h")
      ? 3_600_000
      : 1_000;
  const amount = Number.parseInt(policy.window, 10);
  const windowMs = amount * unit;
  const key = `${scope}:${identifier}`;
  const current = localWindows.get(key);
  if (!current || current.resetAt <= now) {
    localWindows.set(key, { count: 1, resetAt: now + windowMs });
    return { success: true, reset: now + windowMs, remaining: policy.requests - 1 };
  }
  current.count += 1;
  return {
    success: current.count <= policy.requests,
    reset: current.resetAt,
    remaining: Math.max(0, policy.requests - current.count),
  };
}

export async function checkRateLimit(
  scope: RateLimitScope,
  identifier: string,
  now = Date.now(),
) {
  const limiter = getLimiter(scope);
  if (!limiter) {
    if (process.env.NODE_ENV === "production")
      throw new Error("Rate limit distribuído não configurado");
    return localLimit(scope, identifier, now);
  }
  const result = await limiter.limit(identifier);
  if (result.reason === "timeout" && process.env.NODE_ENV === "production")
    return { ...result, success: false };
  return result;
}

export async function assertRateLimit(
  scope: RateLimitScope,
  identifier: string,
) {
  const result = await checkRateLimit(scope, identifier);
  if (!result.success) {
    logSecurityEvent("RATE_LIMITED", { scope, identifierHash: securityIdentifier(identifier) });
    throw new RateLimitExceededError(result.reset);
  }
  return result;
}

export function securityIdentifier(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function requestIdentifierFromHeaders(
  source: Headers,
  suffix = "anonymous",
) {
  const forwarded =
    source.get("x-vercel-forwarded-for") ??
    source.get("x-forwarded-for") ??
    source.get("x-real-ip") ??
    "unknown";
  const ip = forwarded.split(",")[0]!.trim();
  const agent = source.get("user-agent") ?? "unknown";
  return securityIdentifier(`${ip}:${agent}:${suffix}`);
}

export async function serverActionIdentifier(suffix?: string) {
  return requestIdentifierFromHeaders(await headers(), suffix);
}

export function clearRateLimitsForTests() {
  localWindows.clear();
}
