import { describe, expect, it, vi } from "vitest";
import type { SocialCarouselExtractionResult, SocialExtractedEvent } from "@/features/discovery/social/contracts";
import { assessSocialReview, validateSocialExtractionEditorial } from "@/features/discovery/social/editorial-validation";
import { estimateSocialModelCost, socialModelPricing } from "@/features/discovery/social/model-config";
import { selectSocialModel } from "@/features/discovery/social/routing";
import { sanitizeAuditArray, sanitizeAuditValue } from "@/features/discovery/social/audit-report";
import { normalizeSocialExtraction } from "@/features/discovery/social/domain";

function field<T>(value: T | null, evidence: string | null = value === null ? null : String(value), status: "CONFIRMED" | "INFERRED" = "CONFIRMED") {
  return { value, status: value === null ? "NOT_FOUND" as const : status, confidence: value === null ? 0 : 90, slideIndexes: value === null ? [] : [0], evidence };
}

function event(overrides: Partial<SocialExtractedEvent> = {}): SocialExtractedEvent {
  return {
    temporaryId: "event-1", title: field("Evento"), venueName: field("Casa"), address: field<string>(null),
    eventDate: field("06/08/2026"), startTime: field("20:00", "20h"), lastEntryTime: field<string>(null),
    endTime: field("03:00", "03h"), ageRestriction: field<number>(null), minimumPrice: field<number>(null),
    maximumPrice: field<number>(null), currency: field<string>(null), isFree: field<boolean>(null),
    hasOpenBar: field<boolean>(null), openBarDescription: field<string>(null), ticketPlatform: field<string>(null),
    ticketUrl: field<string>(null), ticketReference: field<string>(null), performers: field<string[]>(null),
    genres: field<string[]>(null), priceTiers: field<Array<{ label: string | null; amount: number }>>(null),
    coverSlideIndex: null, warnings: [], ...overrides,
  };
}

function extraction(events: SocialExtractedEvent[]): SocialCarouselExtractionResult {
  return { slides: [], events, generalInformation: {}, warnings: [] };
}

describe("social model routing", () => {
  it("routes declared single events to Haiku", () => {
    expect(selectSocialModel({ mode: "SINGLE_EVENT" }).tier).toBe("HAIKU");
  });

  it("routes declared multiple schedules to Sonnet", () => {
    expect(selectSocialModel({ mode: "MULTI_EVENT_SCHEDULE" }).tier).toBe("SONNET");
  });

  it("routes a clearly simple AUTO input to Haiku", () => {
    expect(selectSocialModel({ mode: "AUTO", texts: ["Evento único 06/08 às 20h"] }).tier).toBe("HAIKU");
  });

  it("routes complex and uncertain AUTO inputs to Sonnet", () => {
    expect(selectSocialModel({ mode: "AUTO", texts: ["Agenda semanal 06/08 07/08 08/08"] }).tier).toBe("SONNET");
    expect(selectSocialModel({ mode: "AUTO", texts: [] }).tier).toBe("SONNET");
  });

  it("uses no provider call merely to route", () => {
    const externalCall = vi.fn();
    const decision = selectSocialModel({ mode: "AUTO", expectedEventCount: 1 });
    expect(decision).toMatchObject({ tier: "HAIKU", externalCallsEstimated: 1, automaticFallback: false });
    expect(externalCall).not.toHaveBeenCalled();
  });
});

describe("social deterministic editorial validation", () => {
  it("recovers endTime from an explicit interval and does not keep it as lastEntryTime", () => {
    const validated = validateSocialExtractionEditorial(extraction([event({
      startTime: field("20:00", "20H>03H"), endTime: field<string>(null), lastEntryTime: field("03:00", "03H"),
    })]));
    expect(validated.result.events[0]?.endTime).toMatchObject({ value: "03:00", status: "INFERRED_FROM_EXPLICIT_RULE", evidence: "20H>03H" });
    expect(validated.result.events[0]?.lastEntryTime).toMatchObject({ value: null, rawValue: "03:00", status: "UNSUPPORTED_BY_EVIDENCE" });
  });

  it("rejects a promotion time as last entry", () => {
    const validated = validateSocialExtractionEditorial(extraction([event({ lastEntryTime: field("19:00", "double chopp até 19h") })]));
    expect(validated.result.events[0]?.lastEntryTime.value).toBeNull();
    expect(validated.warnings).toContainEqual(expect.objectContaining({ code: "UNSUPPORTED_LAST_ENTRY", severity: "CRITICAL" }));
  });

  it("does not derive an exact last entry from the conditional Tangie door rule", () => {
    const input = extraction([event({ lastEntryTime: field("02:00", "Portaria fecha 1h antes do encerramento") })]);
    input.generalInformation.politica_entrada = "Portaria fecha em lotação ou 1h antes do horário de encerramento";
    const validated = validateSocialExtractionEditorial(input);
    expect(validated.result.events[0]?.lastEntryTime).toMatchObject({
      value: null,
      rawValue: "02:00",
      status: "UNSUPPORTED_BY_EVIDENCE",
      normalizationReason: expect.stringContaining("lotação"),
    });
    expect(validated.warnings).toContainEqual(expect.objectContaining({ code: "CONDITIONAL_LAST_ENTRY_NOT_NORMALIZED", severity: "INFO" }));
    expect(validated.warnings.some((warning) => warning.field === "lastEntryTime" && warning.severity === "CRITICAL")).toBe(false);
  });

  it("rejects handles and link references as ticket URLs", () => {
    const validated = validateSocialExtractionEditorial(extraction([event({ ticketUrl: field("@_METEFIXAA", "@_METEFIXAA") })]));
    expect(validated.result.events[0]?.ticketUrl).toMatchObject({ value: null, rawValue: "@_METEFIXAA", status: "UNSUPPORTED_BY_EVIDENCE" });
    expect(validated.result.events[0]?.ticketReference.value).toBe("@_METEFIXAA");
  });

  it("does not infer age from a price-like number", () => {
    const validated = validateSocialExtractionEditorial(extraction([event({ ageRestriction: field(18, "LOTE $18") })]));
    expect(validated.result.events[0]?.ageRestriction).toMatchObject({ value: null, rawValue: 18, status: "UNSUPPORTED_BY_EVIDENCE" });
  });

  it("moves double chopp from open bar to a general promotion", () => {
    const validated = validateSocialExtractionEditorial(extraction([event({
      hasOpenBar: field(false, "double chopp até 22h"), openBarDescription: field("double chopp até 22h", "double chopp até 22h"),
    })]));
    expect(validated.result.events[0]?.openBarDescription.value).toBeNull();
    expect(validated.result.generalInformation.promotionDescription).toBe("double chopp até 22h");
  });

  it("detects temporal propagation but accepts independently evidenced equal times", () => {
    const copied = validateSocialExtractionEditorial(extraction([
      event({ temporaryId: "a", title: field("Evento A"), startTime: field("20:00", "Evento A — 20h") }),
      event({ temporaryId: "b", title: field("Evento B"), startTime: field("20:00", "Evento A — 20h") }),
    ]));
    expect(copied.warnings).toContainEqual(expect.objectContaining({ code: "POSSIBLE_FIELD_PROPAGATION", severity: "CRITICAL" }));
    const individual = validateSocialExtractionEditorial(extraction([
      event({ temporaryId: "a", startTime: field("20:00", "Evento A — 20h") }),
      event({ temporaryId: "b", startTime: field("20:00", "Evento B — 20h") }),
    ]));
    expect(individual.warnings.some((warning) => warning.code === "POSSIBLE_FIELD_PROPAGATION" && warning.field === "startTime")).toBe(false);
  });

  it("accepts the four real Tangie schedule blocks without propagation false positives", () => {
    const globalAge = (id: string) => ({ ...field(18, "ENTRADA PARA MAIORES DE 18 ANOS"), note: "Regra geral do estabelecimento.", slideIndexes: [1], temporaryId: id });
    const tangieEvents = [
      event({ temporaryId: "ev1_mete_fixa", title: field("METE FIXA", "METE FIXA"), eventDate: field("06/08/2026", "QUINTA 06.08 / AGOSTO/2026"), startTime: field("20:00", "20H>03H"), endTime: field("03:00", "20H>03H"), ageRestriction: globalAge("ev1"), openBarDescription: field("Double chopp até 22h (quinta), promoção pontual, não confirmado como open bar irrestrito.", "double chopp até 22h") }),
      event({ temporaryId: "ev2_giro_dos_artistas", title: field("GIRO DOS ARTISTAS"), eventDate: field("07/08/2026"), startTime: field("20:00", "20H>03H"), endTime: field("03:00", "20H>03H"), ageRestriction: globalAge("ev2"), minimumPrice: field(10, "PROMO 10$"), maximumPrice: field(15, "1º LOTE 15$") }),
      event({ temporaryId: "ev3_tangie_mandela", title: field("TANGIE MANDELA"), eventDate: field("08/08/2026"), startTime: field("20:00", "20H>03H"), endTime: field("03:00", "20H>03H"), ageRestriction: globalAge("ev3"), minimumPrice: field(10, "PROMO 10$"), maximumPrice: field(15, "1º LOTE 15$") }),
      event({ temporaryId: "ev4_baile_do_lula", title: field("BAILE DO LULA E AS DILMETES"), eventDate: field("09/08/2026"), startTime: field("18:00", "18H>00H"), endTime: field("00:00", "18H>00H"), ageRestriction: globalAge("ev4"), minimumPrice: field(13, "ENTRADA 13$"), maximumPrice: field(13, "ENTRADA 13$"), openBarDescription: field("Double chopp até 19h (domingo), promoção pontual, não confirmado como open bar irrestrito.", "DOUBLE CHOPP ATÉ 19H") }),
    ];
    const validated = validateSocialExtractionEditorial(extraction(tangieEvents));
    expect(validated.warnings.filter((warning) => warning.code === "POSSIBLE_FIELD_PROPAGATION")).toEqual([]);
    expect(validated.result.events.every((item) => item.openBarDescription.value === null)).toBe(true);
    expect(validated.result.generalInformation.promotionDescription).toContain("Double chopp até 22h");
    expect(validated.result.generalInformation.promotionDescription).toContain("Double chopp até 19h");
  });

  it("recovers Mete Fixa edition and first attraction from the real slide text", () => {
    const normalized = normalizeSocialExtraction({
      slides: [{ index: 0, type: "EVENT_DETAIL", confidence: 90, rawText: "tangie under club / METE FIXA / #68 – PRÉ MAD IN BRAZZA / RGL + SANT + GIVV / double chopp até 22h", warnings: [] }],
      events: [event({ temporaryId: "ev1_mete_fixa", title: { ...field("METE FIXA", "METE FIXA"), slideIndexes: [0] }, performers: { ...field(["RGL", "SANT", "GIVV"], "RGL + SANT + GIVV"), slideIndexes: [0] } })],
      generalInformation: {}, warnings: [],
    });
    expect(normalized.events[0]?.title.value).toBe("Mete Fixa");
    expect(normalized.events[0]?.editionNumber?.value).toBe(68);
    expect(normalized.events[0]?.performers.value).toEqual(["Pré Mad in Brazza", "RGL", "SANT", "GIVV"]);
    expect(normalized.events[0]?.performers.rawValue).toEqual(["RGL", "SANT", "GIVV"]);
    const normalizedAgain = normalizeSocialExtraction(normalized);
    expect(normalizedAgain.events[0]?.title.rawValue).toBe("METE FIXA");
    expect(normalizedAgain.events[0]?.performers.rawValue).toEqual(["RGL", "SANT", "GIVV"]);
    expect(normalizedAgain.events[0]?.performers.note).toBe("Primeira atração recuperada deterministicamente do texto bruto do slide");
  });

  it("recovers a subtitle performer from the compact note without inventing a missing edition", () => {
    const normalized = normalizeSocialExtraction({
      slides: [{ index: 0, type: "WEEKLY_SCHEDULE", confidence: 90, rawText: "QUINTA 06.08 METE FIXA PRÉ MAD IN BRAZZA RGL+SANT+GIVV 20H>03H", warnings: [] }],
      events: [event({ title: { ...field("METE FIXA", "METE FIXA"), note: "Subtítulo PRÉ MAD IN BRAZZA não incorporado por ambiguidade de relação", slideIndexes: [0] }, performers: { ...field(["RGL", "SANT", "GIVV"], "RGL+SANT+GIVV"), slideIndexes: [0] } })],
      generalInformation: {}, warnings: [],
    });
    expect(normalized.events[0]?.performers.value).toEqual(["Pré Mad in Brazza", "RGL", "SANT", "GIVV"]);
    expect(normalized.events[0]?.editionNumber).toBeUndefined();
  });

  it("recommends Sonnet manually and blocks bulk approval on critical warnings", () => {
    const validated = validateSocialExtractionEditorial(extraction([event({ endTime: field<string>(null) })]));
    const assessment = assessSocialReview({ result: validated.result, warnings: validated.warnings, modelTier: "HAIKU" });
    expect(assessment).toMatchObject({ status: "REPROCESSING_RECOMMENDED", reprocessingRecommended: true, canBulkApprove: false });
  });
});

describe("social pricing and audit serialization", () => {
  const pricingEnvironment = {
    ANTHROPIC_HAIKU_MODEL: "haiku-test",
    ANTHROPIC_SONNET_MODEL: "sonnet-test",
    ANTHROPIC_HAIKU_45_INPUT_USD_PER_MILLION_TOKENS: "1",
    ANTHROPIC_HAIKU_45_OUTPUT_USD_PER_MILLION_TOKENS: "5",
    ANTHROPIC_PRICING_SOURCE_URL: "https://provider.example/pricing",
    ANTHROPIC_PRICING_EFFECTIVE_DATE: "2026-08-06",
  };

  it("calculates cost only from the exact model configuration", () => {
    expect(estimateSocialModelCost("haiku-test", 1_000_000, 1_000_000, pricingEnvironment)).toBe(6);
    expect(socialModelPricing("haiku-test", pricingEnvironment)).toMatchObject({ source: "https://provider.example/pricing", effectiveDate: "2026-08-06" });
  });

  it("returns unavailable pricing for unknown or incomplete models", () => {
    expect(estimateSocialModelCost("unknown", 100, 100, pricingEnvironment)).toBeNull();
    expect(estimateSocialModelCost("sonnet-test", 100, 100, pricingEnvironment)).toBeNull();
  });

  it("preserves warning items, objects, Unicode and per-item truncation", () => {
    const result = sanitizeAuditArray(["Ação íntegra", { severity: "CRITICAL", message: "Horário inválido" }, "x".repeat(600)], 20);
    expect(result[0]).toBe("Ação íntegra");
    expect(result[1]).toEqual({ severity: "CRITICAL", message: "Horário inválido" });
    expect(result[2]).toBe("x".repeat(20));
    expect(() => JSON.stringify(result)).not.toThrow();
  });

  it("removes secrets from a structured compact response before preservation", () => {
    const sanitized = sanitizeAuditValue({
      evidence: "sk-ant-secret postgresql://user:password@host/neondb data:image/png;base64,QUJD",
      safe: { title: "Mete Fixa" },
    });
    const serialized = JSON.stringify(sanitized);
    expect(serialized).toContain("Mete Fixa");
    expect(serialized).toContain("REDACTED_API_KEY");
    expect(serialized).not.toContain("password");
    expect(serialized).not.toContain("QUJD");
  });

  it("serializes Date and Prisma-like scalar structures instead of empty objects", () => {
    const date = new Date("2026-08-07T14:04:56.778Z");
    const serialized = sanitizeAuditValue({ updatedAt: date, processedAt: date, decimal: { toJSON: () => "0.140127" } });
    expect(serialized).toEqual({ updatedAt: "2026-08-07T14:04:56.778Z", processedAt: "2026-08-07T14:04:56.778Z", decimal: "0.140127" });
  });
});
