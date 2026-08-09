import Link from "next/link";
import { Feedback, EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { StatusBadge, Card } from "@/components/partner/partner-ui";
import { requireUser } from "@/features/partner/authorization";
import { getPrisma } from "@/lib/db/prisma";
export default async function ClaimsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string }>;
}) {
  const [user, p] = await Promise.all([requireUser(), searchParams]);
  const claims = await getPrisma().venueClaim.findMany({
    where: { claimantUserId: user.id },
    include: { venue: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <>
      <PageHeader
        title="Minhas reivindicações"
        description="Acompanhe as solicitações de representação."
      />
      <Feedback success={p.success} />
      {claims.length ? (
        <div className="grid gap-3">
          {claims.map((c) => (
            <Card key={c.id}>
              <div className="flex justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{c.venue.name}</h2>
                  <p className="text-sm text-neutral-400">
                    {c.relationshipType} ·{" "}
                    {c.createdAt.toLocaleDateString("pt-BR")}
                  </p>
                </div>
                <StatusBadge status={c.status} />
              </div>
              <Link
                className="mt-3 inline-flex text-orange-400"
                href={`/parceiro/reivindicacoes/${c.id}`}
              >
                Ver detalhes
              </Link>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState>Nenhuma reivindicação enviada.</EmptyState>
      )}
    </>
  );
}
