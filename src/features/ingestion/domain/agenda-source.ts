export const agendaSourceTypes = [
  "ADMIN_MANUAL",
  "VENUE_MANUAL",
  "CSV",
  "OFFICIAL_WEBSITE",
  "TICKETING",
  "SEARCH_DISCOVERY",
  "SOCIAL_OFFICIAL_MANUAL_IMPORT",
] as const;
export const agendaSourceStatuses = ["ACTIVE", "PAUSED", "DISABLED"] as const;

export type AgendaSourceType = (typeof agendaSourceTypes)[number];
export type AgendaSourceStatus = (typeof agendaSourceStatuses)[number];

export interface AgendaSourceRecord {
  id: string;
  venueId: string | null;
  name: string;
  type: AgendaSourceType;
  status: AgendaSourceStatus;
  sourceUrl: string | null;
  defaultConfidence: number;
  lastVerifiedAt: Date | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateAgendaSourceInput {
  venueId?: string | undefined;
  name: string;
  type: AgendaSourceType;
  sourceUrl?: string | undefined;
  defaultConfidence: number;
  lastVerifiedAt?: Date | undefined;
  createdById: string;
}
