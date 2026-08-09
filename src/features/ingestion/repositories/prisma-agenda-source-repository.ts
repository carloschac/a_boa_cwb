import type { PrismaClient } from "@/generated/prisma/client";
import type { AgendaSourceRepository } from "./agenda-source-repository";
import type {
  AgendaSourceRecord,
  CreateAgendaSourceInput,
} from "../domain/agenda-source";

type AgendaSourceClient = Pick<PrismaClient, "agendaSource">;

function toRecord(
  source: Awaited<ReturnType<AgendaSourceClient["agendaSource"]["create"]>>,
): AgendaSourceRecord {
  return {
    ...source,
    defaultConfidence: source.defaultConfidence.toNumber(),
  };
}

export class PrismaAgendaSourceRepository implements AgendaSourceRepository {
  constructor(private readonly client: AgendaSourceClient) {}

  async create(input: CreateAgendaSourceInput): Promise<AgendaSourceRecord> {
    const source = await this.client.agendaSource.create({
      data: {
        name: input.name,
        type: input.type,
        defaultConfidence: input.defaultConfidence,
        createdById: input.createdById,
        ...(input.venueId ? { venueId: input.venueId } : {}),
        ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
        ...(input.lastVerifiedAt
          ? { lastVerifiedAt: input.lastVerifiedAt }
          : {}),
      },
    });
    return toRecord(source);
  }

  async findById(id: string): Promise<AgendaSourceRecord | null> {
    const source = await this.client.agendaSource.findUnique({ where: { id } });
    return source ? toRecord(source) : null;
  }
}
