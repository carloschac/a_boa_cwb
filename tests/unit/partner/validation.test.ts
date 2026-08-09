import { describe, expect, it } from "vitest";
import { claimSchema, partnerDraftSchema } from "@/features/partner/validation";
describe("partner inputs", () => {
  it("accepts textual and HTTPS evidence", () =>
    expect(
      claimSchema.parse({
        venueId: "v1",
        relationshipType: "OWNER",
        justification: "Sou responsável legal pelo estabelecimento.",
        evidence: [
          "Contrato disponível para conferência",
          "https://example.com/prova",
        ],
      }),
    ).toBeTruthy());
  it("rejects insecure evidence links", () =>
    expect(() =>
      claimSchema.parse({
        venueId: "v1",
        relationshipType: "OWNER",
        justification: "Sou responsável legal pelo estabelecimento.",
        evidence: ["http://example.com/prova"],
      }),
    ).toThrow());
  it("validates free pricing and event dates", () => {
    const base = {
      title: "Evento parceiro",
      startLocal: "2026-08-10T20:00",
      timezone: "America/Sao_Paulo",
      isFree: true,
      tags: [],
    };
    expect(() => partnerDraftSchema.parse({ ...base, priceMin: 10 })).toThrow();
    expect(() =>
      partnerDraftSchema.parse({ ...base, endLocal: "2026-08-10T19:00" }),
    ).toThrow();
  });
  it("validates last entry and open bar windows", () => {
    const base = {
      title: "Evento parceiro",
      startLocal: "2026-08-10T23:00",
      endLocal: "2026-08-11T05:00",
      timezone: "America/Sao_Paulo",
      isFree: false,
      tags: [],
    };
    expect(
      partnerDraftSchema.parse({
        ...base,
        lastEntryLocal: "2026-08-11T02:00",
        hasOpenBar: true,
        openBarStartLocal: "2026-08-11T00:00",
        openBarEndLocal: "2026-08-11T03:00",
      }),
    ).toBeTruthy();
    expect(() =>
      partnerDraftSchema.parse({
        ...base,
        lastEntryLocal: "2026-08-11T06:00",
      }),
    ).toThrow();
  });
});
