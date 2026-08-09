import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { Card, StatusBadge } from "@/components/partner/partner-ui";
import { requireVenueMembership } from "@/features/partner/authorization";
import { getPrisma } from "@/lib/db/prisma";
export default async function PartnerEventsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireVenueMembership(id);
  const [events, drafts] = await Promise.all([
    getPrisma().event.findMany({
      where: { venueId: id, status: "PUBLISHED" },
      orderBy: { startAt: "desc" },
      take: 50,
    }),
    getPrisma().importedEventDraft.findMany({
      where: { venueId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);
  return (
    <>
      <PageHeader
        title="Agenda e submissões"
        description="Eventos publicados e histórico de revisão."
      />
      <Link
        className="mb-6 inline-flex rounded-lg bg-orange-500 px-4 py-2 font-semibold text-neutral-950"
        href={`/parceiro/estabelecimentos/${id}/eventos/novo`}
      >
        Novo evento
      </Link>
      <h2 className="mb-3 text-xl font-bold">Rascunhos</h2>
      {drafts.length ? (
        <div className="grid gap-3">
          {drafts.map((d) => (
            <Card key={d.id}>
              <div className="flex justify-between">
                <p className="font-semibold">{d.title}</p>
                <StatusBadge status={d.status} />
              </div>
              <Link
                className="mt-3 inline-flex text-orange-400"
                href={`/parceiro/rascunhos/${d.id}`}
              >
                Abrir
              </Link>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState>Nenhuma submissão.</EmptyState>
      )}
      <h2 className="mt-8 mb-3 text-xl font-bold">Publicados</h2>
      {events.length ? (
        <div className="grid gap-3">
          {events.map((e) => (
            <Card key={e.id}>
              <p className="font-semibold">{e.title}</p>
              <p className="text-sm text-neutral-400">
                {e.startAt.toLocaleString("pt-BR")}
              </p>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState>Nenhum evento publicado.</EmptyState>
      )}
    </>
  );
}
