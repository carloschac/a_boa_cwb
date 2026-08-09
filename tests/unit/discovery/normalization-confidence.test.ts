import { describe, expect, it } from "vitest";
import { createCandidateFingerprint, createFuzzyFingerprint, normalizeComparableTitle, normalizeDiscoveredDate } from "@/features/discovery/domain/normalization";
import { validateCandidateDates } from "@/features/discovery/domain/validation";
import { calculateCandidateConfidence } from "@/features/discovery/domain/confidence";
import { decideCandidateOutcome } from "@/features/discovery/domain/decision";
import type { NormalizedEventCandidate } from "@/features/discovery/domain/types";

function candidate(overrides: Partial<NormalizedEventCandidate> = {}): NormalizedEventCandidate {
  const field = (value: unknown) => ({ value, status: "CONFIRMED" as const, confidence: 100, sourceUrl: "https://example.com/e", sourceType: "OFFICIAL_WEBSITE", extractionMethod: "JSON_LD", evidence: "explicit", extractedAt: "2026-08-05T00:00:00Z" });
  return { venueId: "v1", title: "Projeto L — Submundo", normalizedTitle: "projeto l submundo", description: null, startAt: "2026-08-20T23:00:00.000Z", originalStartOffset: "-03:00", endAt: null, lastEntryAt: null, timezone: "America/Sao_Paulo", isFree: null, priceMin: null, priceMax: null, currency: null, ticketUrl: null, organizer: null, attractions: [], hasOpenBar: null, openBarDescription: null, openBarStartAt: null, openBarEndAt: null, externalStatus: null, canonicalUrl: "https://example.com/e", fields: { title: field("Projeto L — Submundo"), venue: field("Submundo"), startAt: field("2026-08-20T23:00:00.000Z") }, warnings: [], criticalWarnings: [], ...overrides };
}

describe("discovery normalization, confidence and outcome", () => {
  it("preserves explicit offsets and normalizes São Paulo local time", () => {
    expect(normalizeDiscoveredDate("2026-08-20T20:00:00", "America/Sao_Paulo")).toEqual({ instant: "2026-08-20T23:00:00.000Z", originalOffset: null });
    expect(normalizeDiscoveredDate("2026-08-20T20:00:00-03:00").originalOffset).toBe("-03:00");
  });

  it("creates stable exact and fuzzy fingerprints", () => {
    const a = createCandidateFingerprint({ venueId: "v1", title: "Projeto L", startAt: "2026-08-20T23:00:00Z", timezone: "America/Sao_Paulo" });
    const b = createCandidateFingerprint({ venueId: "v1", title: "PROJETO L", startAt: "2026-08-20T23:00:00Z", timezone: "America/Sao_Paulo" });
    expect(a).toBe(b);
    expect(normalizeComparableTitle("Projeto L no Submundo", ["Submundo"])).toBe("projeto l");
    expect(createFuzzyFingerprint("Projeto L — Submundo", ["Submundo"])).toBe(createFuzzyFingerprint("PROJETO L no Submundo", ["Submundo"]));
  });

  it("flags impossible, stale, far-future and operational date conflicts", () => {
    const now = new Date("2026-08-05T12:00:00Z");
    expect(validateCandidateDates(candidate({ startAt: "2626-01-01T00:00:00Z" }), { now, pastDays: 1, futureDays: 180 }).criticalWarnings).toContain("Ano anômalo");
    expect(validateCandidateDates(candidate({ startAt: "2026-01-01T00:00:00Z" }), { now, pastDays: 1, futureDays: 180 }).warnings).toContain("Evento fora da janela passada");
    expect(validateCandidateDates(candidate({ startAt: "2027-08-20T00:00:00Z" }), { now, pastDays: 1, futureDays: 180 }).warnings).toContain("Evento além da janela de descoberta");
    expect(validateCandidateDates(candidate({ endAt: "2026-08-20T22:00:00Z", lastEntryAt: "2026-08-21T00:00:00Z" }), { now, pastDays: 1, futureDays: 180 }).criticalWarnings).toEqual(expect.arrayContaining(["Encerramento anterior ou igual à abertura", "Limite de entrada fora da janela do evento"]));
  });

  it("uses the minimum required-field confidence and explicit blockers", () => {
    const verified = calculateCandidateConfidence({ candidate: candidate(), sourceTrustLevel: "OFFICIAL_VENUE", sourceAllowsAutoPublish: false, secondCheckMatched: true });
    expect(verified).toEqual({ overallConfidence: 100, fullyVerified: true, blockers: [] });
    const search = calculateCandidateConfidence({ candidate: candidate(), sourceTrustLevel: "SEARCH_RESULT", sourceAllowsAutoPublish: false, secondCheckMatched: true });
    expect(search.overallConfidence).toBe(35);
    expect(search.fullyVerified).toBe(false);
    const divergent = calculateCandidateConfidence({ candidate: candidate(), sourceTrustLevel: "OFFICIAL_VENUE", sourceAllowsAutoPublish: true, secondCheckMatched: false });
    expect(divergent.blockers).toContain("Segunda coleta não confirmada");
  });

  it("keeps 100% candidates as drafts by default and gates auto-publication", () => {
    const base = { fullyVerified: true, sourceAllowsAutoPublish: true, venuePublished: true, secondCheckMatched: true, hasCriticalWarnings: false, duplicate: false, stale: false };
    expect(decideCandidateOutcome({ ...base, publicationMode: "ALL_AS_DRAFT" })).toBe("SAVE_AS_DRAFT");
    expect(decideCandidateOutcome({ ...base, publicationMode: "AUTO_PUBLISH_FULLY_VERIFIED" })).toBe("ELIGIBLE_FOR_AUTO_PUBLISH");
    expect(decideCandidateOutcome({ ...base, sourceAllowsAutoPublish: false, publicationMode: "AUTO_PUBLISH_FULLY_VERIFIED" })).toBe("REQUIRES_MANUAL_REVIEW");
    expect(decideCandidateOutcome({ ...base, duplicate: true, publicationMode: "AUTO_PUBLISH_FULLY_VERIFIED" })).toBe("DUPLICATE");
  });
});
