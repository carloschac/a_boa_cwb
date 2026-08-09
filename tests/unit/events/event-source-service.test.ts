import { Prisma } from "@/generated/prisma/client";
import { describe, expect, it, vi } from "vitest";
import { setPrimaryEventSource } from "@/features/events/event-source-service";

describe("event publication source association", () => {
  it("demotes existing links and upserts the primary source", async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const upsert = vi.fn().mockResolvedValue({ id: "link-1" });
    const client = {
      agendaSource: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({
            id: "source-1",
            venueId: "venue-1",
            sourceUrl: "https://example.com",
            defaultConfidence: new Prisma.Decimal("0.9"),
            lastVerifiedAt: null,
          }),
      },
      eventSource: { updateMany, upsert },
    } as unknown as Parameters<typeof setPrimaryEventSource>[0];

    await setPrimaryEventSource(client, {
      eventId: "event-1",
      venueId: "venue-1",
      agendaSourceId: "source-1",
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { eventId: "event-1" },
      data: { isPrimary: false },
    });
    expect(upsert).toHaveBeenCalledOnce();
  });

  it("rejects a source owned by another venue", async () => {
    const client = {
      agendaSource: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({ venueId: "venue-2" }),
      },
      eventSource: { updateMany: vi.fn(), upsert: vi.fn() },
    } as unknown as Parameters<typeof setPrimaryEventSource>[0];
    await expect(
      setPrimaryEventSource(client, {
        eventId: "event-1",
        venueId: "venue-1",
        agendaSourceId: "source-1",
      }),
    ).rejects.toThrow("outro estabelecimento");
  });
});
