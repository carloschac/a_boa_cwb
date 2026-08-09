import { redirect } from "next/navigation";
import type { VenueMembershipRole } from "@/generated/prisma/client";
import { auth } from "@/lib/auth/config";
import { getPrisma } from "@/lib/db/prisma";

export {
  assertClaimEligibility,
  assertDraftEditable,
  assertDraftTransition,
  hasPartnerRole,
} from "./policies";
import { hasPartnerRole } from "./policies";
export async function requireUser() {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  return session.user;
}
export async function requireVenueMembership(
  venueId: string,
  minimum: VenueMembershipRole = "EDITOR",
) {
  const user = await requireUser();
  const membership = await getPrisma().venueMembership.findUnique({
    where: { venueId_userId: { venueId, userId: user.id } },
    include: { venue: true },
  });
  if (
    !membership ||
    membership.status !== "ACTIVE" ||
    !hasPartnerRole(membership.role, minimum) ||
    ["ARCHIVED", "SUSPENDED"].includes(membership.venue.status)
  )
    redirect("/parceiro?error=Acesso de parceiro negado");
  return { user, membership };
}
