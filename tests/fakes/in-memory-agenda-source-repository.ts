import type { AgendaSourceRepository } from "@/features/ingestion/repositories/agenda-source-repository";
import type {
  AgendaSourceRecord,
  CreateAgendaSourceInput,
} from "@/features/ingestion/domain/agenda-source";

export class InMemoryAgendaSourceRepository implements AgendaSourceRepository {
  readonly items: AgendaSourceRecord[] = [];

  async create(input: CreateAgendaSourceInput): Promise<AgendaSourceRecord> {
    const now = new Date("2026-07-20T12:00:00.000Z");
    const record: AgendaSourceRecord = {
      id: `source-${this.items.length + 1}`,
      venueId: input.venueId ?? null,
      name: input.name,
      type: input.type,
      status: "ACTIVE",
      sourceUrl: input.sourceUrl ?? null,
      defaultConfidence: input.defaultConfidence,
      lastVerifiedAt: input.lastVerifiedAt ?? null,
      createdById: input.createdById,
      createdAt: now,
      updatedAt: now,
    };
    this.items.push(record);
    return record;
  }

  async findById(id: string): Promise<AgendaSourceRecord | null> {
    return this.items.find((item) => item.id === id) ?? null;
  }
}
