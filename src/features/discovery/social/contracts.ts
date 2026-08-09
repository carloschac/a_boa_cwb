import { z } from "zod";

export const socialSlideTypeSchema = z.enum([
  "WEEKLY_SCHEDULE",
  "EVENT_DETAIL",
  "GENERAL_INFORMATION",
  "VENUE_PROMOTION",
  "MIXED",
  "UNKNOWN",
]);

export const socialFieldStatusSchema = z.enum([
  "CONFIRMED",
  "INFERRED",
  "INFERRED_FROM_EXPLICIT_RULE",
  "AMBIGUOUS",
  "YEAR_AMBIGUOUS",
  "UNSUPPORTED_BY_EVIDENCE",
  "CONFLICTED",
  "NOT_FOUND",
]);

export function socialExtractedFieldSchema<T extends z.ZodType>(value: T) {
  return z
    .object({
      value: value.nullable(),
      status: socialFieldStatusSchema,
      confidence: z.number().int().min(0).max(100),
      slideIndexes: z.array(z.number().int().min(0)).max(20),
      evidence: z.string().max(500).nullable(),
      note: z.string().max(500).nullable().optional(),
      rawValue: value.nullable().optional(),
      normalizedValue: value.nullable().optional(),
      normalizationReason: z.string().max(500).nullable().optional(),
      inferredYear: z.number().int().min(1900).max(2200).nullable().optional(),
    })
    .strict();
}

const stringField = socialExtractedFieldSchema(z.string().max(1_000));
const numberField = socialExtractedFieldSchema(z.number().nonnegative());
const booleanField = socialExtractedFieldSchema(z.boolean());
const stringArrayField = socialExtractedFieldSchema(
  z.array(z.string().max(300)).max(50),
);

export const socialExtractedEventSchema = z
  .object({
    temporaryId: z.string().min(1).max(120),
    title: stringField,
    editionNumber: numberField.optional(),
    venueName: stringField,
    address: stringField,
    eventDate: stringField,
    startTime: stringField,
    lastEntryTime: stringField,
    endTime: stringField,
    ageRestriction: numberField,
    minimumPrice: numberField,
    maximumPrice: numberField,
    currency: stringField,
    isFree: booleanField,
    hasOpenBar: booleanField,
    openBarDescription: stringField,
    ticketPlatform: stringField,
    ticketUrl: stringField,
    ticketReference: stringField,
    performers: stringArrayField,
    genres: stringArrayField,
    priceTiers: socialExtractedFieldSchema(
      z.array(
        z
          .object({
            label: z.string().max(200).nullable(),
            amount: z.number().nonnegative(),
          })
          .strict(),
      ).max(30),
    ),
    coverSlideIndex: z.number().int().min(0).nullable(),
    warnings: z.array(z.string().max(500)).max(50),
  })
  .strict();

export const socialCarouselExtractionResultSchema = z
  .object({
    slides: z
      .array(
        z
          .object({
            index: z.number().int().min(0),
            type: socialSlideTypeSchema,
            confidence: z.number().int().min(0).max(100),
            rawText: z.string().max(20_000),
            warnings: z.array(z.string().max(500)).max(50),
          })
          .strict(),
      )
      .max(20),
    events: z.array(socialExtractedEventSchema).max(50),
    generalInformation: z.record(z.string(), z.unknown()),
    warnings: z.array(z.string().max(500)).max(100),
  })
  .strict();

export type SocialSlideType = z.infer<typeof socialSlideTypeSchema>;
export type SocialExtractedEvent = z.infer<typeof socialExtractedEventSchema>;
export type SocialCarouselExtractionResult = z.infer<
  typeof socialCarouselExtractionResultSchema
>;

export interface SocialCarouselImage {
  index: number;
  originalSlideNumber?: number;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  base64: string;
  contentHash: string;
  width: number;
  height: number;
  localText?: string | null;
}

export const socialCarouselExtractionInputSchema = z.object({
  postUrl: z.url(),
  profileHandle: z.string().min(1).max(100),
  caption: z.string().max(20_000).nullable(),
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  timezone: z.string().min(1).max(100),
  venueName: z.string().max(300).nullable(),
  images: z.array(z.object({
    index: z.number().int().min(0),
    originalSlideNumber: z.number().int().positive().optional(),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    base64: z.string().min(1),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    localText: z.string().nullable().optional(),
  }).strict()).min(1).max(8),
}).strict();

export type SocialCarouselExtractionInput = z.infer<
  typeof socialCarouselExtractionInputSchema
>;

export interface SocialCarouselExtractionUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheCreationTokens: number | null;
  stopReason: string | null;
  requestId: string | null;
  durationMs: number;
  estimatedCostUsd: number | null;
}

export interface SocialCarouselExtractionResponse {
  result: SocialCarouselExtractionResult;
  compactResult?: unknown;
  usage: SocialCarouselExtractionUsage;
  model: string;
  effort: string;
}

export interface SocialCarouselExtractionProvider {
  readonly name: "ANTHROPIC" | "MOCK";
  extract(
    input: SocialCarouselExtractionInput,
  ): Promise<SocialCarouselExtractionResponse>;
}
