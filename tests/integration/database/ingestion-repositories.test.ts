import { Prisma } from "@/generated/prisma/client";
import { describe, expect, it, vi } from "vitest";
import { PrismaAgendaSourceRepository } from "@/features/ingestion/repositories/prisma-agenda-source-repository";

describe("PrismaAgendaSourceRepository", () => {
  it("maps Prisma Decimal values to domain numbers", async () => {
    const timestamp = new Date("2026-07-20T12:00:00.000Z");
    const create = vi.fn().mockResolvedValue({
      id: "source-1",
      venueId: null,
      name: "Administracao",
      type: "ADMIN_MANUAL",
      status: "ACTIVE",
      sourceUrl: null,
      defaultConfidence: new Prisma.Decimal("0.90"),
      lastVerifiedAt: null,
      createdById: "user-1",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    const client = {
      agendaSource: { create, findUnique: vi.fn() },
    } as unknown as ConstructorParameters<
      typeof PrismaAgendaSourceRepository
    >[0];
    const repository = new PrismaAgendaSourceRepository(client);

    const result = await repository.create({
      name: "Administracao",
      type: "ADMIN_MANUAL",
      defaultConfidence: 0.9,
      createdById: "user-1",
    });

    expect(result.defaultConfidence).toBe(0.9);
    expect(create).toHaveBeenCalledOnce();
  });
});
