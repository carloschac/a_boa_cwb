export const DEFAULT_TIMEZONE = "America/Sao_Paulo";
export const RAW_PAYLOAD_RETENTION_DAYS = 90;

export interface ImportedEventInput {
  venueId?: string | undefined;
  title: string;
  description?: string | undefined;
  startAt?: Date | undefined;
  endAt?: Date | undefined;
  timezone: string;
  priceMin?: number | undefined;
  priceMax?: number | undefined;
  isFree?: boolean | undefined;
  externalUrl?: string | undefined;
  sourceUrl?: string | undefined;
  rawPayload?: unknown | undefined;
}
