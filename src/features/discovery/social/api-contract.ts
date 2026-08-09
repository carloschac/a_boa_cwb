import { z } from "zod";
import {
  socialCarouselExtractionResultSchema,
  socialSlideTypeSchema,
  type SocialCarouselExtractionResult,
} from "./contracts";

export const SOCIAL_CAROUSEL_API_CONTRACT_VERSION = "social-carousel-api-v1";

const eventFieldNames = [
  "title", "venueName", "address", "eventDate", "startTime", "lastEntryTime",
  "endTime", "ageRestriction", "minimumPrice", "maximumPrice", "currency",
  "isFree", "hasOpenBar", "openBarDescription", "ticketPlatform", "ticketUrl",
  "ticketReference", "performers", "genres", "priceTiers",
] as const;

// Keep the provider-facing contract stable. Editorial-only statuses are applied
// after hydration and must not change the structured output sent to the model.
const providerEvidenceStatusSchema = z.enum([
  "CONFIRMED",
  "INFERRED",
  "INFERRED_FROM_EXPLICIT_RULE",
  "AMBIGUOUS",
  "CONFLICTED",
  "NOT_FOUND",
]);

const evidenceSchema = z.object({
  field: z.enum(eventFieldNames),
  status: providerEvidenceStatusSchema,
  confidence: z.number().int().min(0).max(100),
  slideIndexes: z.array(z.number().int().min(0)).max(8),
  text: z.string().max(500),
  note: z.string().max(500),
}).strict();

export const socialCarouselApiResultSchema = z.object({
  slides: z.array(z.object({
    index: z.number().int().min(0),
    type: socialSlideTypeSchema,
    confidence: z.number().int().min(0).max(100),
    rawText: z.string().max(20_000),
    warnings: z.array(z.string().max(500)).max(50),
  }).strict()).max(8),
  events: z.array(z.object({
    temporaryId: z.string().min(1).max(120),
    title: z.string().max(1_000),
    venueName: z.string().max(1_000),
    address: z.string().max(1_000),
    eventDate: z.string().max(1_000),
    startTime: z.string().max(1_000),
    lastEntryTime: z.string().max(1_000),
    endTime: z.string().max(1_000),
    ageRestriction: z.number().min(-1),
    minimumPrice: z.number().min(-1),
    maximumPrice: z.number().min(-1),
    currency: z.string().max(1_000),
    isFree: z.enum(["TRUE", "FALSE", "UNKNOWN"]),
    hasOpenBar: z.enum(["TRUE", "FALSE", "UNKNOWN"]),
    openBarDescription: z.string().max(1_000),
    ticketPlatform: z.string().max(1_000),
    ticketUrl: z.string().max(1_000),
    ticketReference: z.string().max(1_000),
    performers: z.array(z.string().max(300)).max(50),
    genres: z.array(z.string().max(300)).max(50),
    priceTiers: z.array(z.object({
      label: z.string().max(200),
      amount: z.number().nonnegative(),
    }).strict()).max(30),
    coverSlideIndex: z.number().int().min(-1),
    evidence: z.array(evidenceSchema).max(40),
    warnings: z.array(z.string().max(500)).max(50),
  }).strict()).max(50),
  generalInformation: z.array(z.object({
    key: z.string().max(200),
    value: z.string().max(2_000),
  }).strict()).max(50),
  warnings: z.array(z.string().max(500)).max(100),
}).strict();

export type SocialCarouselApiResult = z.infer<typeof socialCarouselApiResultSchema>;
type ApiEvent = SocialCarouselApiResult["events"][number];
type EvidenceField = typeof eventFieldNames[number];

export function hydrateSocialCarouselApiResult(api: SocialCarouselApiResult): SocialCarouselExtractionResult {
  return socialCarouselExtractionResultSchema.parse({
    slides: api.slides,
    events: api.events.map((event) => ({
      temporaryId: event.temporaryId,
      title: stringField(event, "title"), venueName: stringField(event, "venueName"),
      address: stringField(event, "address"), eventDate: stringField(event, "eventDate"),
      startTime: stringField(event, "startTime"), lastEntryTime: stringField(event, "lastEntryTime"),
      endTime: stringField(event, "endTime"), ageRestriction: numberField(event, "ageRestriction"),
      minimumPrice: numberField(event, "minimumPrice"), maximumPrice: numberField(event, "maximumPrice"),
      currency: stringField(event, "currency"), isFree: booleanField(event, "isFree"),
      hasOpenBar: booleanField(event, "hasOpenBar"), openBarDescription: stringField(event, "openBarDescription"),
      ticketPlatform: stringField(event, "ticketPlatform"), ticketUrl: stringField(event, "ticketUrl"),
      ticketReference: stringField(event, "ticketReference"), performers: arrayField(event, "performers"),
      genres: arrayField(event, "genres"), priceTiers: priceTierField(event),
      coverSlideIndex: event.coverSlideIndex < 0 ? null : event.coverSlideIndex,
      warnings: event.warnings,
    })),
    generalInformation: Object.fromEntries(api.generalInformation.map(({ key, value }) => [key, value])),
    warnings: api.warnings,
  });
}

function field<T>(event: ApiEvent, name: EvidenceField, value: T | null) {
  const evidence = event.evidence.find((item) => item.field === name);
  return {
    value,
    status: evidence?.status ?? (value === null ? "NOT_FOUND" : "CONFIRMED"),
    confidence: evidence?.confidence ?? (value === null ? 0 : 100),
    slideIndexes: evidence?.slideIndexes ?? [],
    evidence: evidence?.text || null,
    note: evidence?.note || null,
  };
}

function stringField(event: ApiEvent, name: EvidenceField) {
  const value = event[name as keyof ApiEvent];
  return field(event, name, typeof value === "string" && value.length ? value : null);
}

function numberField(event: ApiEvent, name: "ageRestriction" | "minimumPrice" | "maximumPrice") {
  const value = event[name];
  return field(event, name, value < 0 ? null : value);
}

function booleanField(event: ApiEvent, name: "isFree" | "hasOpenBar") {
  const value = event[name];
  return field(event, name, value === "UNKNOWN" ? null : value === "TRUE");
}

function arrayField(event: ApiEvent, name: "performers" | "genres") {
  return field(event, name, event[name].length ? event[name] : null);
}

function priceTierField(event: ApiEvent) {
  return field(event, "priceTiers", event.priceTiers.length
    ? event.priceTiers.map(({ label, amount }) => ({ label: label || null, amount }))
    : null);
}
