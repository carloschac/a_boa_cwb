import { notFound } from "next/navigation";
import { cancelClaim } from "@/features/partner/actions";
import { requireUser } from "@/features/partner/authorization";
import { getPrisma } from "@/lib/db/prisma";
import { PageHeader } from "@/components/admin/admin-ui";
import { StatusBadge, Card } from "@/components/partner/partner-ui";
export default async function ClaimPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const claim = await getPrisma().venueClaim.findFirst({
    where: { id, claimantUserId: user.id },
    include: { venue: true },
  });
  if (!claim) notFound();
  return (
    <>
      <PageHeader
        title={claim.venue.name}
        description="Detalhes da reivindicação"
      />
      <Card>
        <StatusBadge status={claim.status} />
        <dl className="mt-5 grid gap-4">
          <div>
            <dt className="text-sm text-neutral-500">Vínculo</dt>
            <dd>{claim.relationshipType}</dd>
          </div>
          <div>
            <dt className="text-sm text-neutral-500">Justificativa</dt>
            <dd>{claim.justification}</dd>
          </div>
          <div>
            <dt className="text-sm text-neutral-500">Evidências</dt>
            <dd>
              <pre className="text-sm whitespace-pre-wrap">
                {JSON.stringify(claim.evidence, null, 2)}
              </pre>
            </dd>
          </div>
          {claim.reviewNotes && (
            <div>
              <dt className="text-sm text-neutral-500">
                Retorno administrativo
              </dt>
              <dd>{claim.reviewNotes}</dd>
            </div>
          )}
        </dl>
        {claim.status === "PENDING" && (
          <form action={cancelClaim.bind(null, id)} className="mt-6">
            <button
              className="rounded-lg border border-red-800 px-4 py-2 text-red-300"
              type="submit"
            >
              Cancelar reivindicação
            </button>
          </form>
        )}
      </Card>
    </>
  );
}
