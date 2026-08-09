import type { VenueMembershipRole } from "@/generated/prisma/client";
const rank: Record<VenueMembershipRole, number> = {
  EDITOR: 1,
  MANAGER: 2,
  OWNER: 3,
};
export function hasPartnerRole(
  actual: VenueMembershipRole,
  minimum: VenueMembershipRole,
) {
  return rank[actual] >= rank[minimum];
}
export function assertDraftEditable(status: string) {
  if (!new Set(["DRAFT", "NEEDS_CORRECTION"]).has(status))
    throw new Error("Este rascunho não pode ser editado");
}
export function assertDraftTransition(from: string, to: string) {
  const allowed: Record<string, string[]> = {
    DRAFT: ["PENDING_REVIEW", "CANCELLED"],
    PENDING_REVIEW: ["NEEDS_CORRECTION", "APPROVED", "REJECTED", "CANCELLED"],
    POSSIBLE_DUPLICATE: ["NEEDS_CORRECTION", "APPROVED", "REJECTED"],
    NEEDS_CORRECTION: ["PENDING_REVIEW", "CANCELLED"],
    APPROVED: ["PUBLISHED"],
    REJECTED: [],
    PUBLISHED: [],
    CANCELLED: [],
  };
  if (!allowed[from]?.includes(to))
    throw new Error(`Transição inválida: ${from} → ${to}`);
}
export function assertClaimEligibility(input: {
  hasPendingClaim: boolean;
  hasActiveMembership: boolean;
}) {
  if (input.hasPendingClaim)
    throw new Error("Já existe uma reivindicação pendente");
  if (input.hasActiveMembership)
    throw new Error("Você já representa este estabelecimento");
}
