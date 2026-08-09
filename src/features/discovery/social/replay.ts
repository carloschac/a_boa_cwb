import { socialCarouselApiResultSchema } from "./api-contract";
import { hydrateSocialCarouselApiResult } from "./api-contract";
import { buildSocialExtractionAuditReport, buildSocialReconciliationAuditReport } from "./audit-report";
import { normalizeSocialExtraction, reconcileSocialExtraction, type SocialNormalizationContext } from "./domain";
import { validateSocialExtractionEditorial } from "./editorial-validation";

export function replaySocialProviderResponse(rawResponse: unknown, context: SocialNormalizationContext = {}) {
  const compact = socialCarouselApiResultSchema.parse(rawResponse);
  const editorial = hydrateSocialCarouselApiResult(compact);
  const normalized = normalizeSocialExtraction(editorial, context);
  const validation = validateSocialExtractionEditorial(normalized);
  const reconciliationAudit = buildSocialReconciliationAuditReport(validation.result);
  const reconciled = reconcileSocialExtraction(validation.result, context);
  return {
    compactValidation: "PASS" as const,
    editorialValidation: "PASS" as const,
    beforeReconciliation: buildSocialExtractionAuditReport(validation.result),
    editorialWarnings: validation.warnings,
    reconciliation: reconciliationAudit,
    result: reconciled,
  };
}
