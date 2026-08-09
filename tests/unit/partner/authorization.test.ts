import { describe, expect, it } from "vitest";
import {
  assertClaimEligibility,
  assertDraftEditable,
  assertDraftTransition,
  hasPartnerRole,
} from "@/features/partner/policies";
describe("partner authorization policies", () => {
  it("applies the role hierarchy", () => {
    expect(hasPartnerRole("EDITOR", "EDITOR")).toBe(true);
    expect(hasPartnerRole("MANAGER", "EDITOR")).toBe(true);
    expect(hasPartnerRole("EDITOR", "MANAGER")).toBe(false);
    expect(hasPartnerRole("OWNER", "MANAGER")).toBe(true);
  });
  it("blocks duplicate claims and active members", () => {
    expect(() =>
      assertClaimEligibility({
        hasPendingClaim: true,
        hasActiveMembership: false,
      }),
    ).toThrow(/pendente/);
    expect(() =>
      assertClaimEligibility({
        hasPendingClaim: false,
        hasActiveMembership: true,
      }),
    ).toThrow(/representa/);
  });
  it.each(["DRAFT", "NEEDS_CORRECTION"])("allows editing %s", (status) =>
    expect(() => assertDraftEditable(status)).not.toThrow(),
  );
  it.each(["PENDING_REVIEW", "APPROVED", "PUBLISHED", "REJECTED", "CANCELLED"])(
    "blocks editing %s",
    (status) => expect(() => assertDraftEditable(status)).toThrow(),
  );
  it("allows correction and resubmission but blocks direct publication", () => {
    expect(() =>
      assertDraftTransition("PENDING_REVIEW", "NEEDS_CORRECTION"),
    ).not.toThrow();
    expect(() =>
      assertDraftTransition("NEEDS_CORRECTION", "PENDING_REVIEW"),
    ).not.toThrow();
    expect(() =>
      assertDraftTransition("PENDING_REVIEW", "PUBLISHED"),
    ).toThrow();
  });
});
