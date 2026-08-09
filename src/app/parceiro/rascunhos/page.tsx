import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { Card, StatusBadge } from "@/components/partner/partner-ui";
import { requireUser } from "@/features/partner/authorization";
import { getPrisma } from "@/lib/db/prisma";
export default async function DraftsPage() {
  const user = await requireUser();
  const drafts = await getPrisma().importedEventDraft.findMany({
    where: {
      venue: { memberships: { some: { userId: user.id, status: "ACTIVE" } } },
    },
    include: { venue: true },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  return (
    <>
      <PageHeader
        title="Rascunhos"
        description="Histórico de submissões dos seus estabelecimentos."
      />
      {drafts.length ? (
        <div className="grid gap-3">
          {drafts.map((d) => (
            <Card key={d.id}>
              <div className="flex justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{d.title}</h2>
                  <p className="text-sm text-neutral-400">{d.venue?.name}</p>
                </div>
                <StatusBadge status={d.status} />
              </div>
              <Link
                className="mt-3 inline-flex text-orange-400"
                href={`/parceiro/rascunhos/${d.id}`}
              >
                Ver submissão
              </Link>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState>Nenhum rascunho.</EmptyState>
      )}
    </>
  );
}
