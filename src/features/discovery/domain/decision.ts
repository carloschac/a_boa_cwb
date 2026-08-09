import type { CandidateOutcome } from "./types";

export function decideCandidateOutcome(input: {
  status?: string;
  fullyVerified: boolean;
  publicationMode: "ALL_AS_DRAFT" | "AUTO_PUBLISH_FULLY_VERIFIED";
  sourceAllowsAutoPublish: boolean;
  venuePublished: boolean;
  secondCheckMatched: boolean;
  hasCriticalWarnings: boolean;
  duplicate: boolean;
  stale: boolean;
  existingDraftId?: string | null;
  aiRequired?: boolean;
  aiPassed?: boolean;
}): CandidateOutcome {
  if (input.status === "REJECTED") return "REJECTED";
  if (input.stale) return "STALE";
  if (input.duplicate) return "DUPLICATE";
  if (input.hasCriticalWarnings) return "CONFLICTED";
  if (!input.fullyVerified) return input.existingDraftId ? "UPDATE_EXISTING_DRAFT" : "SAVE_AS_DRAFT";
  if (input.publicationMode === "ALL_AS_DRAFT") return input.existingDraftId ? "UPDATE_EXISTING_DRAFT" : "SAVE_AS_DRAFT";
  const eligible = input.sourceAllowsAutoPublish && input.venuePublished && input.secondCheckMatched && (!input.aiRequired || input.aiPassed);
  return eligible ? "ELIGIBLE_FOR_AUTO_PUBLISH" : "REQUIRES_MANUAL_REVIEW";
}
