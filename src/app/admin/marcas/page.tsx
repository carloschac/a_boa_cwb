import {
  AdminTable,
  EditLink,
  EmptyState,
  Feedback,
  PageHeader,
} from "@/components/admin/admin-ui";
import { VenueBrandForm } from "@/components/admin/brand-form";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export default async function VenueBrandsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const message = await searchParams;
  const brands = await getPrisma().venueBrand.findMany({
    include: { _count: { select: { venues: true } } },
    orderBy: { name: "asc" },
    take: 100,
  });
  return (
    <>
      <PageHeader
        title="Marcas"
        description="Redes, franquias e grupos com unidades independentes."
      />
      <Feedback {...message} />
      <section className="mb-8">
        <VenueBrandForm />
      </section>
      {brands.length === 0 ? (
        <EmptyState>Nenhuma marca cadastrada.</EmptyState>
      ) : (
        <AdminTable
          headers={["Nome", "Slug", "Status", "Unidades", "Ações"]}
        >
          {brands.map((brand) => (
            <tr key={brand.id}>
              <td className="px-4 py-3">{brand.name}</td>
              <td className="px-4 py-3">{brand.slug}</td>
              <td className="px-4 py-3">{brand.status}</td>
              <td className="px-4 py-3">{brand._count.venues}</td>
              <td className="px-4 py-3">
                <EditLink href={`/admin/marcas/${brand.id}`} />
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
}
