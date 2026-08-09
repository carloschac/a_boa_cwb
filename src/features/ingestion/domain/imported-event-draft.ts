import type { ImportedEventInput } from "../contracts/imported-event-input";

export const importedEventDraftStatuses = [
  "DRAFT",
  "PENDING_REVIEW",
  "POSSIBLE_DUPLICATE",
  "NEEDS_CORRECTION",
  "APPROVED",
  "REJECTED",
  "PUBLISHED",
  "CANCELLED",
] as const;

export type ImportedEventDraftStatus =
  (typeof importedEventDraftStatuses)[number];

export interface ImportedEventDraftRecord extends ImportedEventInput {
  id: string;
  agendaSourceId: string;
  submittedById: string | null;
  normalizedTitle: string;
  confidence: number;
  status: ImportedEventDraftStatus;
  rawPayloadExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateImportedEventDraftInput extends ImportedEventInput {
  agendaSourceId: string;
  submittedById?: string | undefined;
  confidence: number;
}
