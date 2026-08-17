import type { CrawlFrequency } from "@/generated/prisma/client";

const FREQUENCY_MS: Record<Exclude<CrawlFrequency, "MANUAL">, number> = {
  DAILY: 24 * 60 * 60 * 1_000,
  WEEKLY: 7 * 24 * 60 * 60 * 1_000,
  MONTHLY: 30 * 24 * 60 * 60 * 1_000,
};

export interface SchedulableSource {
  status: "ACTIVE" | "PAUSED" | "DISABLED";
  crawlFrequency: CrawlFrequency;
  lastSuccessfulRunAt: Date | null;
  lastFailedRunAt: Date | null;
}

export function nextEligibleCollection(source: SchedulableSource): Date | null {
  if (source.status !== "ACTIVE" || source.crawlFrequency === "MANUAL") return null;
  const lastAttempt = latest(source.lastSuccessfulRunAt, source.lastFailedRunAt);
  return lastAttempt ? new Date(lastAttempt.getTime() + FREQUENCY_MS[source.crawlFrequency]) : new Date(0);
}

export function isSourceDue(source: SchedulableSource, now = new Date()) {
  const next = nextEligibleCollection(source);
  return next !== null && next <= now;
}

function latest(first: Date | null, second: Date | null) {
  if (!first) return second;
  if (!second) return first;
  return first > second ? first : second;
}
