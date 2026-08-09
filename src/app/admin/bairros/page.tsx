import {
  AdminTable,
  EditLink,
  EmptyState,
  Feedback,
  PageHeader,
} from "@/components/admin/admin-ui";
import { NeighborhoodForm } from "@/components/admin/basic-forms";
import {
  saveNeighborhood,
  setBasicActive,
} from "@/features/admin/catalog-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function NeighborhoodsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const message = await searchParams;
  const db = getPrisma();
  const [items, cities] = await Promise.all([
    db.neighborhood.findMany({
      include: { city: true },
      orderBy: { name: "asc" },
      take: 100,
    }),
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader
        title="Bairros"
        description="Bairros organizados por cidade."
      />
      <Feedback {...message} />
      <section className="mb-8">
        <NeighborhoodForm
          action={saveNeighborhood.bind(null, null)}
          cities={cities}
        />
      </section>
      {items.length === 0 ? (
        <EmptyState>Nenhum bairro cadastrado.</EmptyState>
      ) : (
        <AdminTable headers={["Nome", "Cidade", "Slug", "Estado", "Acoes"]}>
          {items.map((item) => (
            <tr key={item.id}>
              <td className="px-4 py-3">{item.name}</td>
              <td className="px-4 py-3">{item.city.name}</td>
              <td className="px-4 py-3">{item.slug}</td>
              <td className="px-4 py-3">{item.active ? "Ativo" : "Inativo"}</td>
              <td className="px-4 py-3">
                <div className="flex gap-3">
                  <EditLink href={`/admin/bairros/${item.id}`} />
                  <form
                    action={setBasicActive.bind(
                      null,
                      "bairros",
                      item.id,
                      !item.active,
                    )}
                  >
                    <button type="submit">
                      {item.active ? "Desativar" : "Ativar"}
                    </button>
                  </form>
                </div>
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
}
