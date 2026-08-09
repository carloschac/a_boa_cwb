import {
  AdminTable,
  EditLink,
  EmptyState,
  Feedback,
  PageHeader,
} from "@/components/admin/admin-ui";
import { VenueForm } from "@/components/admin/catalog-forms";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function VenuesPage({
  searchParams,
}: {
  searchParams: Promise<{
    success?: string;
    error?: string;
    brandId?: string;
  }>;
}) {
  const message = await searchParams;
  const db = getPrisma();
  const [items, cities, neighborhoods, categories, brands, tags] =
    await Promise.all([
    db.venue.findMany({
      include: { city: true, neighborhood: true, brand: true, tags: true },
      orderBy: { name: "asc" },
      take: 100,
    }),
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.neighborhood.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
    }),
    db.category.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.venueBrand.findMany({
      where: { status: { not: "ARCHIVED" } },
      orderBy: { name: "asc" },
    }),
    db.tag.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader
        title="Estabelecimentos"
        description="Cadastro e curadoria dos locais."
      />
      <Feedback {...message} />
      <section className="mb-8">
        <VenueForm
          cities={cities}
          neighborhoods={neighborhoods}
          categories={categories}
          brands={brands}
          tags={tags}
          defaultBrandId={message.brandId}
        />
      </section>
      {items.length === 0 ? (
        <EmptyState>Nenhum estabelecimento cadastrado.</EmptyState>
      ) : (
        <AdminTable
          headers={[
            "Nome",
            "Marca",
            "Cidade",
            "Bairro",
            "Status",
            "Tags",
            "Acoes",
          ]}
        >
          {items.map((item) => (
            <tr key={item.id}>
              <td className="px-4 py-3">{item.name}</td>
              <td className="px-4 py-3">{item.brand?.name ?? "—"}</td>
              <td className="px-4 py-3">{item.city.name}</td>
              <td className="px-4 py-3">{item.neighborhood.name}</td>
              <td className="px-4 py-3">{item.status}</td>
              <td className="px-4 py-3">{item.tags.length}</td>
              <td className="px-4 py-3">
                <EditLink href={`/admin/estabelecimentos/${item.id}`} />
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
}
