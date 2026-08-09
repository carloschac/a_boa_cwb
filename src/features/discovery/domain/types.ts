export const EVENT_FIELD_NAMES = [
  "title",
  "venue",
  "address",
  "startAt",
  "lastEntryAt",
  "endAt",
  "isFree",
  "minimumPrice",
  "maximumPrice",
  "ticketUrl",
  "hasOpenBar",
  "openBarDescription",
  "openBarStartAt",
  "openBarEndAt",
  "organizer",
] as const;

export type EventFieldName = (typeof EVENT_FIELD_NAMES)[number];
export type ExtractedFieldStatus =
  | "CONFIRMED"
  | "INFERRED"
  | "AMBIGUOUS"
  | "CONFLICTED"
  | "NOT_FOUND";

export interface ExtractedField<T = unknown> {
  value: T | null;
  status: ExtractedFieldStatus;
  confidence: number;
  sourceUrl: string;
  sourceType: string;
  extractionMethod: string;
  evidence: string | null;
  extractedAt: string;
}

export interface NormalizedEventCandidate {
  venueId: string | null;
  title: string | null;
  normalizedTitle: string | null;
  description: string | null;
  startAt: string | null;
  originalStartOffset: string | null;
  endAt: string | null;
  lastEntryAt: string | null;
  timezone: string;
  isFree: boolean | null;
  priceMin: number | null;
  priceMax: number | null;
  currency: string | null;
  ticketUrl: string | null;
  organizer: string | null;
  attractions: string[];
  hasOpenBar: boolean | null;
  openBarDescription: string | null;
  openBarStartAt: string | null;
  openBarEndAt: string | null;
  externalStatus: string | null;
  canonicalUrl: string;
  fields: Partial<Record<EventFieldName, ExtractedField>>;
  warnings: string[];
  criticalWarnings: string[];
}

export interface CollectedPage {
  requestedUrl: string;
  finalUrl: string;
  canonicalUrl: string;
  status: number;
  contentType: string;
  contentLength: number;
  contentHash: string;
  etag: string | null;
  lastModified: string | null;
  body: string;
  fetchedAt: string;
  redirects: string[];
}

export interface SearchResult {
  url: string;
  title: string;
  snippet: string;
  rank: number;
}

export interface SearchOptions {
  limit?: number;
  allowedDomains?: string[];
}

export interface WebSearchProvider {
  readonly name: string;
  isAvailable(): boolean;
  search(query: string, options?: SearchOptions): Promise<SearchResult[]>;
}

export type CandidateOutcome =
  | "SAVE_AS_DRAFT"
  | "UPDATE_EXISTING_DRAFT"
  | "ELIGIBLE_FOR_AUTO_PUBLISH"
  | "REQUIRES_MANUAL_REVIEW"
  | "CONFLICTED"
  | "REJECTED"
  | "DUPLICATE"
  | "STALE";
