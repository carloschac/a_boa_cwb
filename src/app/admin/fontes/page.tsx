import {
  AdminTable,
  EditLink,
  EmptyState,
  Feedback,
  PageHeader,
} from "@/components/admin/admin-ui";
import { SourceForm } from "@/components/admin/catalog-forms";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function SourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const message = await searchParams;
  const db = getPrisma();
  const [items, venues] = await Promise.all([
    db.agendaSource.findMany({
      where: { type: { in: ["ADMIN_MANUAL", "VENUE_MANUAL"] } },
      include: { venue: true },
      orderBy: { name: "asc" },
      take: 100,
    }),
    db.venue.findMany({ orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader
        title="Fontes manuais"
        description="Origem e confiabilidade das agendas."
      />
      <Feedback {...message} />
      <section className="mb-8">
        <SourceForm venues={venues} />
      </section>
      {items.length === 0 ? (
        <EmptyState>Nenhuma fonte cadastrada.</EmptyState>
      ) : (
        <AdminTable
          headers={[
            "Nome",
            "Tipo",
            "Estabelecimento",
            "Confianca",
            "Estado",
            "Acoes",
          ]}
        >
          {items.map((item) => (
            <tr key={item.id}>
              <td className="px-4 py-3">{item.name}</td>
              <td className="px-4 py-3">{item.type}</td>
              <td className="px-4 py-3">{item.venue?.name ?? "Geral"}</td>
              <td className="px-4 py-3">{item.defaultConfidence.toString()}</td>
              <td className="px-4 py-3">{item.status}</td>
              <td className="px-4 py-3">
                <EditLink href={`/admin/fontes/${item.id}`} />
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
}
