import { load } from "cheerio";
import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";
import { canonicalizeUrl, DEFAULT_DISCOVERY_TIMEZONE, normalizeDiscoveredDate } from "../domain/normalization";
import type { CollectedPage, EventFieldName, ExtractedField, NormalizedEventCandidate } from "../domain/types";

export interface EventExtractionContext {
  venueId: string | null;
  venueName: string | null;
  sourceType: string;
  sourceTrustLevel: string;
  timezone?: string;
}

export function extractEventsFromPage(page: CollectedPage, context: EventExtractionContext): NormalizedEventCandidate[] {
  const $ = load(page.body);
  const jsonLdEvents = extractJsonLdNodes($).filter(isEventNode);
  if (jsonLdEvents.length) return jsonLdEvents.map((node, index) => candidateFromJsonLd(node, page, context, index));
  const generic = candidateFromHtml($, page, context);
  const explicitEventPage = /(^|\b)event(\b|$)/i.test(meta($, "property", "og:type") ?? "");
  return generic.startAt || explicitEventPage ? [generic] : [];
}

function extractJsonLdNodes($: ReturnType<typeof load>): Record<string, unknown>[] {
  const nodes: Record<string, unknown>[] = [];
  $("script[type='application/ld+json']").each((_index, element) => {
    const content = $(element).text().trim();
    if (!content) return;
    try {
      flattenJsonLd(JSON.parse(content), nodes);
    } catch {
      // Invalid JSON-LD is ignored; OpenGraph/HTML remain available as fallbacks.
    }
  });
  return nodes;
}

function flattenJsonLd(value: unknown, target: Record<string, unknown>[]) {
  if (Array.isArray(value)) {
    for (const item of value) flattenJsonLd(item, target);
    return;
  }
  if (!value || typeof value !== "object") return;
  const object = value as Record<string, unknown>;
  if (Array.isArray(object["@graph"])) flattenJsonLd(object["@graph"], target);
  target.push(object);
}

function isEventNode(node: Record<string, unknown>) {
  const type = node["@type"];
  return Array.isArray(type) ? type.some((item) => String(item).toLowerCase() === "event") : String(type).toLowerCase() === "event";
}

function candidateFromJsonLd(node: Record<string, unknown>, page: CollectedPage, context: EventExtractionContext, index: number): NormalizedEventCandidate {
  const timezone = context.timezone ?? DEFAULT_DISCOVERY_TIMEZONE;
  const startRaw = stringValue(node.startDate);
  const endRaw = stringValue(node.endDate);
  const start = normalizeDiscoveredDate(startRaw, timezone);
  const end = normalizeDiscoveredDate(endRaw, timezone);
  const title = stringValue(node.name);
  const location = recordValue(node.location);
  const locationName = stringValue(location?.name);
  const address = formatAddress(location?.address);
  const offers = firstRecord(node.offers);
  const price = numericValue(offers?.lowPrice ?? offers?.price);
  const highPrice = numericValue(offers?.highPrice);
  const currency = stringValue(offers?.priceCurrency);
  const offerUrl = stringValue(offers?.url);
  const organizer = stringValue(recordValue(node.organizer)?.name);
  const lastEntry = normalizeDiscoveredDate(stringValue(node.lastEntryTime), timezone);
  const openBarProperty = findAdditionalProperty(node.additionalProperty, "open bar");
  const hasOpenBar = booleanValue(node.hasOpenBar) ?? booleanValue(openBarProperty?.value);
  const openBarDescription = stringValue(node.openBarDescription) ?? stringValue(openBarProperty?.description);
  const openBarStart = normalizeDiscoveredDate(stringValue(node.openBarStartDate), timezone);
  const openBarEnd = normalizeDiscoveredDate(stringValue(node.openBarEndDate), timezone);
  const fields: Partial<Record<EventFieldName, ExtractedField>> = {};
  addField(fields, "title", title, page, context, `JSON-LD[${index}].name`);
  addField(fields, "venue", locationName ?? context.venueName, page, context, `JSON-LD[${index}].location.name`);
  addField(fields, "address", address, page, context, `JSON-LD[${index}].location.address`);
  addField(fields, "startAt", start.instant, page, context, `JSON-LD[${index}].startDate`);
  addField(fields, "endAt", end.instant, page, context, `JSON-LD[${index}].endDate`);
  addField(fields, "lastEntryAt", lastEntry.instant, page, context, `JSON-LD[${index}].lastEntryTime`);
  addField(fields, "minimumPrice", price, page, context, `JSON-LD[${index}].offers.price`);
  addField(fields, "maximumPrice", highPrice, page, context, `JSON-LD[${index}].offers.highPrice`);
  addField(fields, "ticketUrl", offerUrl, page, context, `JSON-LD[${index}].offers.url`);
  addField(fields, "organizer", organizer, page, context, `JSON-LD[${index}].organizer.name`);
  const isFree = booleanValue(node.isAccessibleForFree);
  addField(fields, "isFree", isFree, page, context, `JSON-LD[${index}].isAccessibleForFree`);
  addField(fields, "hasOpenBar", hasOpenBar, page, context, `JSON-LD[${index}].hasOpenBar/additionalProperty`);
  addField(fields, "openBarDescription", openBarDescription, page, context, `JSON-LD[${index}].openBarDescription`);
  addField(fields, "openBarStartAt", openBarStart.instant, page, context, `JSON-LD[${index}].openBarStartDate`);
  addField(fields, "openBarEndAt", openBarEnd.instant, page, context, `JSON-LD[${index}].openBarEndDate`);
  return {
    venueId: context.venueId,
    title,
    normalizedTitle: title ? normalizeEventTitle(title) : null,
    description: stringValue(node.description),
    startAt: start.instant,
    originalStartOffset: start.originalOffset,
    endAt: end.instant,
    lastEntryAt: lastEntry.instant,
    timezone,
    isFree,
    priceMin: price,
    priceMax: highPrice,
    currency,
    ticketUrl: resolveOptionalUrl(offerUrl, page.finalUrl),
    organizer,
    attractions: extractPerformers(node.performer),
    hasOpenBar,
    openBarDescription,
    openBarStartAt: openBarStart.instant,
    openBarEndAt: openBarEnd.instant,
    externalStatus: stringValue(node.eventStatus),
    canonicalUrl: resolveOptionalUrl(stringValue(node.url), page.canonicalUrl) ?? page.canonicalUrl,
    fields,
    warnings: [],
    criticalWarnings: [],
  };
}

function candidateFromHtml($: ReturnType<typeof load>, page: CollectedPage, context: EventExtractionContext): NormalizedEventCandidate {
  const timezone = context.timezone ?? DEFAULT_DISCOVERY_TIMEZONE;
  const title = meta($, "property", "og:title") ?? ($("h1").first().text().trim() || null);
  const description = meta($, "property", "og:description") ?? meta($, "name", "description");
  const startRaw = $("time[datetime]").first().attr("datetime") ?? $("[data-start-date]").first().attr("data-start-date") ?? null;
  const start = normalizeDiscoveredDate(startRaw, timezone);
  const fields: Partial<Record<EventFieldName, ExtractedField>> = {};
  addField(fields, "title", title, page, context, meta($, "property", "og:title") ? "meta[property=og:title]" : "h1", "HTML_METADATA");
  addField(fields, "venue", context.venueName, page, context, "source.venue", "SOURCE_ASSOCIATION");
  addField(fields, "startAt", start.instant, page, context, "time[datetime]", "HTML_SEMANTIC");
  return {
    venueId: context.venueId,
    title,
    normalizedTitle: title ? normalizeEventTitle(title) : null,
    description,
    startAt: start.instant,
    originalStartOffset: start.originalOffset,
    endAt: null,
    lastEntryAt: null,
    timezone,
    isFree: null,
    priceMin: null,
    priceMax: null,
    currency: null,
    ticketUrl: null,
    organizer: null,
    attractions: [],
    hasOpenBar: null,
    openBarDescription: null,
    openBarStartAt: null,
    openBarEndAt: null,
    externalStatus: null,
    canonicalUrl: page.canonicalUrl,
    fields,
    warnings: start.instant ? [] : ["Abertura não encontrada em dados estruturados"],
    criticalWarnings: [],
  };
}

function addField(
  fields: Partial<Record<EventFieldName, ExtractedField>>,
  name: EventFieldName,
  value: unknown,
  page: CollectedPage,
  context: EventExtractionContext,
  evidence: string,
  method = "JSON_LD",
) {
  fields[name] = {
    value: value ?? null,
    status: value === null || value === undefined || value === "" ? "NOT_FOUND" : "CONFIRMED",
    confidence: value === null || value === undefined || value === "" ? 0 : context.sourceTrustLevel === "OFFICIAL_VENUE" ? 100 : 95,
    sourceUrl: page.canonicalUrl,
    sourceType: context.sourceType,
    extractionMethod: method,
    evidence: value === null || value === undefined ? null : `${evidence}: ${String(value).slice(0, 300)}`,
    extractedAt: page.fetchedAt,
  };
}

function meta($: ReturnType<typeof load>, attribute: "name" | "property", value: string): string | null {
  return $(`meta[${attribute}='${value}']`).attr("content")?.trim() || null;
}
function stringValue(value: unknown): string | null { return typeof value === "string" && value.trim() ? value.trim() : null; }
function numericValue(value: unknown): number | null { const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(",", ".")) : Number.NaN; return Number.isFinite(parsed) ? parsed : null; }
function booleanValue(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "string" && /^(true|false)$/i.test(value)) return value.toLowerCase() === "true";
  return null;
}
function recordValue(value: unknown): Record<string, unknown> | null { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null; }
function firstRecord(value: unknown): Record<string, unknown> | null { return recordValue(Array.isArray(value) ? value[0] : value); }
function formatAddress(value: unknown): string | null {
  if (typeof value === "string") return value;
  const address = recordValue(value);
  if (!address) return null;
  return [address.streetAddress, address.addressLocality, address.addressRegion, address.postalCode].map(stringValue).filter(Boolean).join(", ") || null;
}
function extractPerformers(value: unknown): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return values.map((item) => stringValue(recordValue(item)?.name) ?? stringValue(item)).filter((item): item is string => Boolean(item));
}
function resolveOptionalUrl(value: string | null, base: string): string | null { if (!value) return null; try { return canonicalizeUrl(value, base); } catch { return null; } }
function findAdditionalProperty(value: unknown, name: string): Record<string, unknown> | null {
  const items = Array.isArray(value) ? value : value ? [value] : [];
  return items.map(recordValue).find((item) => item && stringValue(item.name)?.toLowerCase() === name) ?? null;
}
