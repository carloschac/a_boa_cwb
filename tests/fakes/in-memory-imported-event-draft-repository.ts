import type { ImportedEventDraftRepository } from "@/features/ingestion/repositories/imported-event-draft-repository";
import type {
  CreateImportedEventDraftInput,
  ImportedEventDraftRecord,
} from "@/features/ingestion/domain/imported-event-draft";

type RepositoryInput = CreateImportedEventDraftInput & {
  normalizedTitle: string;
  rawPayloadExpiresAt?: Date;
};

export class InMemoryImportedEventDraftRepository implements ImportedEventDraftRepository {
  readonly items: ImportedEventDraftRecord[] = [];

  async create(input: RepositoryInput): Promise<ImportedEventDraftRecord> {
    const now = new Date("2026-07-20T12:00:00.000Z");
    const record: ImportedEventDraftRecord = {
      id: `draft-${this.items.length + 1}`,
      agendaSourceId: input.agendaSourceId,
      submittedById: input.submittedById ?? null,
      title: input.title,
      normalizedTitle: input.normalizedTitle,
      timezone: input.timezone,
      confidence: input.confidence,
      status: "DRAFT",
      rawPayloadExpiresAt: input.rawPayloadExpiresAt ?? null,
      createdAt: now,
      updatedAt: now,
      ...(input.venueId ? { venueId: input.venueId } : {}),
      ...(input.description ? { description: input.description } : {}),
      ...(input.startAt ? { startAt: input.startAt } : {}),
      ...(input.endAt ? { endAt: input.endAt } : {}),
      ...(input.priceMin !== undefined ? { priceMin: input.priceMin } : {}),
      ...(input.priceMax !== undefined ? { priceMax: input.priceMax } : {}),
      ...(input.isFree !== undefined ? { isFree: input.isFree } : {}),
      ...(input.externalUrl ? { externalUrl: input.externalUrl } : {}),
      ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
      ...(input.rawPayload !== undefined
        ? { rawPayload: input.rawPayload }
        : {}),
    };
    this.items.push(record);
    return record;
  }

  async findById(id: string): Promise<ImportedEventDraftRecord | null> {
    return this.items.find((item) => item.id === id) ?? null;
  }
}
