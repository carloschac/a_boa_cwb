import {
  AdminTable,
  EditLink,
  EmptyState,
  Feedback,
  PageHeader,
} from "@/components/admin/admin-ui";
import { EventForm } from "@/components/admin/catalog-forms";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string; warning?: string }>;
}) {
  const message = await searchParams;
  const db = getPrisma();
  const [items, venues, tags, sourceRows] = await Promise.all([
    db.event.findMany({
      include: { venue: true },
      orderBy: { startAt: "desc" },
      take: 100,
    }),
    db.venue.findMany({ orderBy: { name: "asc" } }),
    db.tag.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.agendaSource.findMany({
      where: {
        status: "ACTIVE",
        type: { in: ["ADMIN_MANUAL", "VENUE_MANUAL"] },
      },
      include: { venue: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const sources = sourceRows.map((source) => ({
    id: source.id,
    name: source.name,
    venueName: source.venue?.name ?? null,
  }));
  return (
    <>
      <PageHeader
        title="Eventos"
        description="Agenda administrativa e publicacao."
      />
      <Feedback {...message} />
      <section className="mb-8">
        <EventForm
          venues={venues}
          tags={tags}
          sources={sources}
        />
      </section>
      {items.length === 0 ? (
        <EmptyState>Nenhum evento cadastrado.</EmptyState>
      ) : (
        <AdminTable
          headers={[
            "Titulo",
            "Estabelecimento",
            "Inicio UTC",
            "Status",
            "Acoes",
          ]}
        >
          {items.map((item) => (
            <tr key={item.id}>
              <td className="px-4 py-3">{item.title}</td>
              <td className="px-4 py-3">{item.venue.name}</td>
              <td className="px-4 py-3">{item.startAt.toISOString()}</td>
              <td className="px-4 py-3">{item.status}</td>
              <td className="px-4 py-3">
                <EditLink href={`/admin/eventos/${item.id}`} />
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
}
