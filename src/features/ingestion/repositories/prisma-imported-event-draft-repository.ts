import type { PrismaClient } from "@/generated/prisma/client";
import type { ImportedEventDraftRepository } from "./imported-event-draft-repository";
import type {
  CreateImportedEventDraftInput,
  ImportedEventDraftRecord,
} from "../domain/imported-event-draft";

type DraftClient = Pick<PrismaClient, "importedEventDraft">;
type PrismaDraft = Awaited<
  ReturnType<DraftClient["importedEventDraft"]["create"]>
>;

function toRecord(draft: PrismaDraft): ImportedEventDraftRecord {
  return {
    id: draft.id,
    agendaSourceId: draft.agendaSourceId,
    venueId: draft.venueId ?? undefined,
    submittedById: draft.submittedById,
    title: draft.title,
    normalizedTitle: draft.normalizedTitle,
    description: draft.description ?? undefined,
    startAt: draft.startAt ?? undefined,
    endAt: draft.endAt ?? undefined,
    timezone: draft.timezone,
    priceMin: draft.priceMin?.toNumber(),
    priceMax: draft.priceMax?.toNumber(),
    isFree: draft.isFree ?? undefined,
    externalUrl: draft.externalUrl ?? undefined,
    sourceUrl: draft.sourceUrl ?? undefined,
    confidence: draft.confidence.toNumber(),
    rawPayload: draft.rawPayload ?? undefined,
    status: draft.status,
    rawPayloadExpiresAt: draft.rawPayloadExpiresAt,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt,
  };
}

export class PrismaImportedEventDraftRepository implements ImportedEventDraftRepository {
  constructor(private readonly client: DraftClient) {}

  async create(
    input: CreateImportedEventDraftInput & {
      normalizedTitle: string;
      rawPayloadExpiresAt?: Date;
    },
  ): Promise<ImportedEventDraftRecord> {
    const draft = await this.client.importedEventDraft.create({
      data: {
        agendaSourceId: input.agendaSourceId,
        title: input.title,
        normalizedTitle: input.normalizedTitle,
        timezone: input.timezone,
        confidence: input.confidence,
        ...(input.venueId ? { venueId: input.venueId } : {}),
        ...(input.submittedById ? { submittedById: input.submittedById } : {}),
        ...(input.description ? { description: input.description } : {}),
        ...(input.startAt ? { startAt: input.startAt } : {}),
        ...(input.endAt ? { endAt: input.endAt } : {}),
        ...(input.priceMin !== undefined ? { priceMin: input.priceMin } : {}),
        ...(input.priceMax !== undefined ? { priceMax: input.priceMax } : {}),
        ...(input.isFree !== undefined ? { isFree: input.isFree } : {}),
        ...(input.externalUrl ? { externalUrl: input.externalUrl } : {}),
        ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
        ...(input.rawPayload !== undefined
          ? { rawPayload: input.rawPayload as never }
          : {}),
        ...(input.rawPayloadExpiresAt
          ? { rawPayloadExpiresAt: input.rawPayloadExpiresAt }
          : {}),
      },
    });
    return toRecord(draft);
  }

  async findById(id: string): Promise<ImportedEventDraftRecord | null> {
    const draft = await this.client.importedEventDraft.findUnique({
      where: { id },
    });
    return draft ? toRecord(draft) : null;
  }
}
