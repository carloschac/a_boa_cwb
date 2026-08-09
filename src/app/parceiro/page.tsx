import Link from "next/link";
import { EmptyState, Feedback, PageHeader } from "@/components/admin/admin-ui";
import { Card, StatusBadge } from "@/components/partner/partner-ui";
import { requireUser } from "@/features/partner/authorization";
import { getPrisma } from "@/lib/db/prisma";

export default async function PartnerPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const memberships = await getPrisma().venueMembership.findMany({
    where: { userId: user.id, status: "ACTIVE" },
    include: {
      venue: {
        include: { _count: { select: { events: true, drafts: true } } },
      },
    },
    orderBy: { updatedAt: "desc" },
  });
  return (
    <>
      <PageHeader
        title="Área do parceiro"
        description="Gerencie submissões dos estabelecimentos que você representa."
      />
      <Feedback error={query.error} />
      {memberships.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {memberships.map((m) => (
            <Card key={m.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">{m.venue.name}</h2>
                  <p className="mt-1 text-sm text-neutral-400">
                    Papel: {m.role}
                  </p>
                </div>
                <StatusBadge status={m.status} />
              </div>
              <p className="mt-4 text-sm text-neutral-400">
                {m.venue._count.events} eventos · {m.venue._count.drafts}{" "}
                submissões
              </p>
              <Link
                className="mt-5 inline-flex text-orange-400"
                href={`/parceiro/estabelecimentos/${m.venueId}`}
              >
                Abrir estabelecimento
              </Link>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState>
          Você ainda não representa nenhum estabelecimento.{" "}
          <Link className="text-orange-400" href="/parceiro/reivindicar">
            Solicite uma representação.
          </Link>
        </EmptyState>
      )}
    </>
  );
}
