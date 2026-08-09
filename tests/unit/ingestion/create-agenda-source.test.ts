import { describe, expect, it } from "vitest";
import { CreateAgendaSource } from "@/features/ingestion/services/create-agenda-source";
import { InMemoryAgendaSourceRepository } from "../../fakes/in-memory-agenda-source-repository";

describe("CreateAgendaSource", () => {
  it("validates and persists a manual source", async () => {
    const repository = new InMemoryAgendaSourceRepository();
    const service = new CreateAgendaSource(repository);

    const source = await service.execute({
      name: "Agenda oficial do parceiro",
      type: "VENUE_MANUAL",
      sourceUrl: "https://example.com/agenda",
      defaultConfidence: 0.9,
      createdById: "user-1",
      venueId: "venue-1",
    });

    expect(source.status).toBe("ACTIVE");
    expect(repository.items).toHaveLength(1);
  });

  it("rejects confidence outside the accepted range", () => {
    const service = new CreateAgendaSource(
      new InMemoryAgendaSourceRepository(),
    );
    expect(() =>
      service.execute({
        name: "Fonte invalida",
        type: "ADMIN_MANUAL",
        defaultConfidence: 1.1,
        createdById: "user-1",
      }),
    ).toThrow();
  });
});
