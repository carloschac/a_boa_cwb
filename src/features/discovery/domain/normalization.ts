import { createHash } from "node:crypto";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";

export const DEFAULT_DISCOVERY_TIMEZONE = "America/Sao_Paulo";

export function canonicalizeUrl(value: string, base?: string): string {
  const url = new URL(value, base);
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid|gclid|mc_)/i.test(key)) url.searchParams.delete(key);
  }
  url.hostname = url.hostname.toLowerCase();
  if ((url.protocol === "https:" && url.port === "443") || (url.protocol === "http:" && url.port === "80")) url.port = "";
  return url.toString();
}

export function normalizeDiscoveredDate(
  value: unknown,
  timezone = DEFAULT_DISCOVERY_TIMEZONE,
): { instant: string | null; originalOffset: string | null } {
  if (typeof value !== "string" || !value.trim()) return { instant: null, originalOffset: null };
  const raw = value.trim();
  const offset = raw.match(/(Z|[+-]\d{2}:?\d{2})$/)?.[1] ?? null;
  const date = offset ? new Date(raw) : fromZonedTime(raw, timezone);
  if (Number.isNaN(date.getTime())) return { instant: null, originalOffset: offset };
  return { instant: date.toISOString(), originalOffset: offset };
}

export function createCandidateFingerprint(input: {
  venueId: string;
  title: string;
  startAt: string | Date;
  timezone?: string;
}): string {
  const localStart = formatInTimeZone(
    new Date(input.startAt),
    input.timezone ?? DEFAULT_DISCOVERY_TIMEZONE,
    "yyyy-MM-dd|HH:mm",
  );
  return createHash("sha256")
    .update(`${input.venueId}|${normalizeEventTitle(input.title)}|${localStart}`)
    .digest("hex");
}

export function normalizeComparableTitle(title: string, venueNames: string[] = []): string {
  let normalized = normalizeEventTitle(title);
  for (const name of venueNames) {
    const venue = normalizeEventTitle(name);
    normalized = normalized
      .replace(new RegExp(`(?:\\s+no|\\s+na|\\s+em)?\\s+${escapeRegExp(venue)}$`, "i"), "")
      .trim();
  }
  return normalized.replace(/\b(no|na|em)\b/g, " ").replace(/\s+/g, " ").trim();
}

export function createFuzzyFingerprint(title: string, venueNames: string[] = []): string {
  return createHash("sha256").update(normalizeComparableTitle(title, venueNames)).digest("hex");
}

export function hashNormalizedCandidate(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
