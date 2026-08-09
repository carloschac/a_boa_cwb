import { describe, expect, it } from "vitest";
import { brandCompletionSchema, eventDraftSchema, eventSubmissionSchema, partnerEventSubmissionSchema, venueCompletionSchema, venueDraftSchema } from "@/features/forms/form-schemas";

const tags = { tag1: { selected: true, weight: "80" } };
const venue = { name: "Casa Aurora", slug: "casa-aurora", description: "Texto preservado", cityId: "city", neighborhoodId: "", categoryId: "", brandId: "", branchName: "", addressLine: "Rua Teste, 10", postalCode: "", externalUrl: "", latitude: "", longitude: "", priceLevel: "", status: "DRAFT", tags };
const event = { venueId: "venue", title: "Noite de jazz", slug: "noite-de-jazz", description: "Descrição preservada", startLocal: "2026-08-08T22:00", lastEntryLocal: "", endLocal: "2026-08-09T02:00", timezone: "America/Sao_Paulo", priceMin: "30", priceMax: "50", isFree: false, hasOpenBar: false, openBarDescription: "Não deve ativar open bar", openBarStartLocal: "", openBarEndLocal: "", externalUrl: "https://example.com/evento", sourceUrl: "", partnerNotes: "", status: "DRAFT", primarySourceId: "", tags };

describe("schemas de formulários persistentes", () => {
  it("aceita rascunho incompleto e exige bairro apenas na conclusão", () => {
    expect(venueDraftSchema.safeParse(venue).success).toBe(true);
    const result = venueCompletionSchema.safeParse(venue);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.flatten().fieldErrors.neighborhoodId).toContain("Selecione o bairro do estabelecimento");
    expect(venue.name).toBe("Casa Aurora");
    expect(venue.description).toBe("Texto preservado");
  });

  it("diferencia obrigatório, opcional, slug e URL HTTPS", () => {
    expect(brandCompletionSchema.safeParse({ name: "", slug: "Inválido", description: "", websiteUrl: "http://example.com", status: "ACTIVE" }).success).toBe(false);
    expect(brandCompletionSchema.safeParse({ name: "Marca", slug: "marca", description: "", websiteUrl: "", status: "ACTIVE" }).success).toBe(true);
  });

  it("preserva campos condicionais e rejeita preço em evento gratuito", () => {
    const invalid = eventSubmissionSchema.safeParse({ ...event, isFree: true });
    expect(invalid.success).toBe(false);
    expect(event.openBarDescription).toBe("Não deve ativar open bar");
  });

  it("valida ordem das datas sem corrigir silenciosamente", () => {
    const result = eventSubmissionSchema.safeParse({ ...event, lastEntryLocal: "2026-08-08T21:00" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.flatten().fieldErrors.lastEntryLocal?.[0]).toMatch(/depois da abertura/);
  });

  it("aceita meia-noite, open bar parcial e evento de parceiro", () => {
    const result = partnerEventSubmissionSchema.safeParse({ ...event, slug: "rascunho", hasOpenBar: true, openBarStartLocal: "2026-08-08T23:00", openBarEndLocal: "2026-08-09T01:00" });
    expect(result.success).toBe(true);
  });

  it("rascunho de evento aceita campos principais vazios", () => {
    expect(eventDraftSchema.safeParse({ ...event, title: "", slug: "", venueId: "", startLocal: "" }).success).toBe(true);
  });
});
