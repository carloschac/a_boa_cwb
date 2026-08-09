import { describe, expect, it } from "vitest";
import {
  CreateImportedEventDraft,
  normalizeEventTitle,
} from "@/features/ingestion/services/create-imported-event-draft";
import { InMemoryImportedEventDraftRepository } from "../../fakes/in-memory-imported-event-draft-repository";

describe("CreateImportedEventDraft", () => {
  it("normalizes titles and keeps the original timezone", async () => {
    const repository = new InMemoryImportedEventDraftRepository();
    const now = new Date("2026-07-20T12:00:00.000Z");
    const service = new CreateImportedEventDraft(repository, () => now);

    const draft = await service.execute({
      agendaSourceId: "source-1",
      title: "  Música & Verão!  ",
      timezone: "America/Sao_Paulo",
      confidence: 0.85,
      rawPayload: { row: 1 },
    });

    expect(draft.normalizedTitle).toBe("musica verao");
    expect(draft.timezone).toBe("America/Sao_Paulo");
    expect(draft.rawPayloadExpiresAt?.toISOString()).toBe(
      "2026-10-18T12:00:00.000Z",
    );
  });

  it("rejects an end date before the start date", () => {
    const service = new CreateImportedEventDraft(
      new InMemoryImportedEventDraftRepository(),
    );
    expect(() =>
      service.execute({
        agendaSourceId: "source-1",
        title: "Evento invalido",
        timezone: "America/Sao_Paulo",
        confidence: 0.8,
        startAt: new Date("2026-08-01T23:00:00.000Z"),
        endAt: new Date("2026-08-01T22:00:00.000Z"),
      }),
    ).toThrow();
  });
});

describe("normalizeEventTitle", () => {
  it("produces a deterministic key component", () => {
    expect(normalizeEventTitle("Festa: Anos 80")).toBe("festa anos 80");
    expect(normalizeEventTitle("FESTA — ANOS 80")).toBe("festa anos 80");
  });
});
