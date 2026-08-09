import type {
  CreateImportedEventDraftInput,
  ImportedEventDraftRecord,
} from "../domain/imported-event-draft";

export interface ImportedEventDraftRepository {
  create(
    input: CreateImportedEventDraftInput & {
      normalizedTitle: string;
      rawPayloadExpiresAt?: Date | undefined;
    },
  ): Promise<ImportedEventDraftRecord>;
  findById(id: string): Promise<ImportedEventDraftRecord | null>;
}
