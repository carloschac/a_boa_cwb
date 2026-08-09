import type { PrismaClient } from "@/generated/prisma/client";

type SourceClient = Pick<PrismaClient, "agendaSource" | "eventSource">;

export async function setPrimaryEventSource(
  client: SourceClient,
  input: { eventId: string; venueId: string; agendaSourceId: string },
) {
  const source = await client.agendaSource.findUniqueOrThrow({
    where: { id: input.agendaSourceId },
  });
  if (source.venueId && source.venueId !== input.venueId) {
    throw new Error("Fonte pertence a outro estabelecimento");
  }
  await client.eventSource.updateMany({
    where: { eventId: input.eventId },
    data: { isPrimary: false },
  });
  return client.eventSource.upsert({
    where: {
      eventId_agendaSourceId: {
        eventId: input.eventId,
        agendaSourceId: input.agendaSourceId,
      },
    },
    update: {
      isPrimary: true,
      sourceUrl: source.sourceUrl,
      confidence: source.defaultConfidence,
      lastVerifiedAt: source.lastVerifiedAt,
    },
    create: {
      eventId: input.eventId,
      agendaSourceId: input.agendaSourceId,
      isPrimary: true,
      sourceUrl: source.sourceUrl,
      confidence: source.defaultConfidence,
      lastVerifiedAt: source.lastVerifiedAt,
    },
  });
}
