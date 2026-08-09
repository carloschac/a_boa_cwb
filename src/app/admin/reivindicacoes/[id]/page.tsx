import { notFound } from "next/navigation";
import { PageHeader, TextArea } from "@/components/admin/admin-ui";
import { Card, StatusBadge } from "@/components/partner/partner-ui";
import { reviewClaim } from "@/features/partner/actions";
import { getPrisma } from "@/lib/db/prisma";
export default async function AdminClaimPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const claim = await getPrisma().venueClaim.findUnique({
    where: { id },
    include: {
      venue: true,
      claimant: true,
      reviewedBy: true,
      membership: true,
    },
  });
  if (!claim) notFound();
  return (
    <>
      <PageHeader
        title={claim.venue.name}
        description={`Solicitante: ${claim.claimant.name ?? claim.claimant.email}`}
      />
      <Card>
        <StatusBadge status={claim.status} />
        <p className="mt-4">
          <strong>Vínculo:</strong> {claim.relationshipType}
        </p>
        <p className="mt-3 whitespace-pre-wrap">{claim.justification}</p>
        <pre className="mt-4 overflow-auto rounded-lg bg-neutral-950 p-4 text-sm">
          {JSON.stringify(claim.evidence, null, 2)}
        </pre>
        {claim.reviewNotes && (
          <p className="mt-4 text-neutral-300">
            Observação: {claim.reviewNotes}
          </p>
        )}
      </Card>
      {claim.status === "PENDING" && (
        <form
          action={async (fd) => {
            "use server";
            const decision = String(fd.get("decision")) as
              | "APPROVED"
              | "REJECTED"
              | "CANCELLED";
            await reviewClaim(id, decision, String(fd.get("notes") ?? ""));
          }}
          className="mt-6 grid gap-4 rounded-2xl border border-neutral-800 p-5"
        >
          <TextArea label="Observações / justificativa" name="notes" />
          <div className="flex flex-wrap gap-3">
            <button
              className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold"
              name="decision"
              value="APPROVED"
            >
              Aprovar
            </button>
            <button
              className="rounded-lg bg-red-700 px-4 py-2 font-semibold"
              name="decision"
              value="REJECTED"
            >
              Rejeitar
            </button>
            <button
              className="rounded-lg border border-neutral-700 px-4 py-2"
              name="decision"
              value="CANCELLED"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </>
  );
}
