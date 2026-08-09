import { describe, expect, it } from "vitest";
import {
  buildEventData,
  eventSchema,
  generateDeduplicationKey,
} from "@/features/events/event-domain";
import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";

const base = {
  venueId: "venue-1",
  title: "Noite de Música",
  slug: "noite-de-musica",
  startLocal: "2026-08-10T20:00",
  timezone: "America/Sao_Paulo",
  isFree: false,
  status: "DRAFT" as const,
  tags: [],
};

describe("event validation", () => {
  it("converts local time to UTC and preserves timezone", () => {
    const data = buildEventData(eventSchema.parse(base));
    expect(data.startAt.toISOString()).toBe("2026-08-10T23:00:00.000Z");
    expect(data.timezone).toBe("America/Sao_Paulo");
  });

  it("rejects an end before start", () => {
    expect(() =>
      eventSchema.parse({ ...base, endLocal: "2026-08-10T19:00" }),
    ).toThrow();
  });

  it("rejects prices for a free event", () => {
    expect(() =>
      eventSchema.parse({ ...base, isFree: true, priceMin: 10 }),
    ).toThrow();
  });

  it("requires a source when publishing", () => {
    expect(() => eventSchema.parse({ ...base, status: "PUBLISHED" })).toThrow();
  });

  it("converts operational times and open bar to UTC", () => {
    const data = buildEventData(
      eventSchema.parse({
        ...base,
        endLocal: "2026-08-11T02:00",
        lastEntryLocal: "2026-08-11T00:30",
        hasOpenBar: true,
        openBarDescription: "Bebidas selecionadas",
        openBarStartLocal: "2026-08-10T21:00",
        openBarEndLocal: "2026-08-11T01:00",
      }),
    );
    expect(data.lastEntryAt?.toISOString()).toBe("2026-08-11T03:30:00.000Z");
    expect(data.openBarStartAt?.toISOString()).toBe(
      "2026-08-11T00:00:00.000Z",
    );
    expect(data.hasOpenBar).toBe(true);
  });

  it("rejects operational times outside the event", () => {
    expect(() =>
      eventSchema.parse({
        ...base,
        endLocal: "2026-08-11T02:00",
        lastEntryLocal: "2026-08-11T03:00",
      }),
    ).toThrow();
    expect(() =>
      eventSchema.parse({
        ...base,
        hasOpenBar: true,
        openBarStartLocal: "2026-08-10T19:00",
      }),
    ).toThrow();
  });

  it("clears open bar details when it is disabled", () => {
    const data = buildEventData(
      eventSchema.parse({
        ...base,
        hasOpenBar: false,
        openBarDescription: "Não deve persistir",
        openBarStartLocal: "2026-08-10T21:00",
      }),
    );
    expect(data.openBarDescription).toBeNull();
    expect(data.openBarStartAt).toBeNull();
  });

  it("accepts last entry equal to closing", () => {
    expect(
      eventSchema.parse({
        ...base,
        endLocal: "2026-08-11T02:00",
        lastEntryLocal: "2026-08-11T02:00",
      }),
    ).toBeTruthy();
  });

  it("keeps free/paid independent from open bar", () => {
    expect(
      eventSchema.parse({ ...base, isFree: true, hasOpenBar: false }),
    ).toBeTruthy();
    expect(
      eventSchema.parse({
        ...base,
        priceMin: 50,
        hasOpenBar: true,
      }),
    ).toBeTruthy();
  });

  it("accepts full-event, partial and hourless open bar", () => {
    for (const openBar of [
      {
        openBarStartLocal: "2026-08-10T20:00",
        openBarEndLocal: "2026-08-11T02:00",
      },
      {
        openBarStartLocal: "2026-08-10T21:00",
        openBarEndLocal: "2026-08-11T00:00",
      },
      {},
    ]) {
      expect(
        eventSchema.parse({
          ...base,
          endLocal: "2026-08-11T02:00",
          hasOpenBar: true,
          ...openBar,
        }),
      ).toBeTruthy();
    }
  });
});

describe("deterministic duplicate key", () => {
  it("normalizes the title", () => {
    expect(normalizeEventTitle("  Noite de MÚSICA! ")).toBe("noite de musica");
  });

  it("returns the same key for equivalent titles", () => {
    const startAt = new Date("2026-08-10T23:00:00.000Z");
    const first = generateDeduplicationKey({
      venueId: "venue-1",
      title: "Noite de Música",
      startAt,
      timezone: "America/Sao_Paulo",
    });
    const second = generateDeduplicationKey({
      venueId: "venue-1",
      title: "NOITE DE MUSICA!",
      startAt,
      timezone: "America/Sao_Paulo",
    });
    expect(first).toBe(second);
    expect(first).toHaveLength(64);
  });
});
