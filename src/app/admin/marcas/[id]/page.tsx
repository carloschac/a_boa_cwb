import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminTable,
  EditLink,
  EmptyState,
  Feedback,
  PageHeader,
} from "@/components/admin/admin-ui";
import { VenueBrandForm } from "@/components/admin/brand-form";
import { setVenueBrandStatus } from "@/features/admin/brand-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export default async function VenueBrandDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const [{ id }, message] = await Promise.all([params, searchParams]);
  const brand = await getPrisma().venueBrand.findUnique({
    where: { id },
    include: {
      venues: {
        include: { city: true, neighborhood: true },
        orderBy: { name: "asc" },
      },
    },
  });
  if (!brand) notFound();
  return (
    <>
      <PageHeader
        title={brand.name}
        description={`${brand.venues.length} unidade(s) vinculada(s).`}
      />
      <Feedback {...message} />
      <VenueBrandForm id={id} record={brand} />
      <div className="my-6 flex flex-wrap gap-3">
        {brand.status !== "ACTIVE" && (
          <form action={setVenueBrandStatus.bind(null, id, "ACTIVE")}>
            <button type="submit">Ativar marca</button>
          </form>
        )}
        {brand.status !== "INACTIVE" && (
          <form action={setVenueBrandStatus.bind(null, id, "INACTIVE")}>
            <button type="submit">Desativar marca</button>
          </form>
        )}
        {brand.status !== "ARCHIVED" && (
          <form action={setVenueBrandStatus.bind(null, id, "ARCHIVED")}>
            <button type="submit">Arquivar marca</button>
          </form>
        )}
        <Link
          className="text-orange-400 hover:text-orange-300"
          href={`/admin/estabelecimentos?brandId=${brand.id}`}
        >
          Criar nova unidade vinculada
        </Link>
      </div>
      <h2 className="mb-4 text-xl font-bold">Unidades</h2>
      {brand.venues.length === 0 ? (
        <EmptyState>Nenhuma unidade vinculada.</EmptyState>
      ) : (
        <AdminTable
          headers={["Nome", "Unidade", "Cidade", "Bairro", "Status", "Ações"]}
        >
          {brand.venues.map((venue) => (
            <tr key={venue.id}>
              <td className="px-4 py-3">{venue.name}</td>
              <td className="px-4 py-3">{venue.branchName ?? "—"}</td>
              <td className="px-4 py-3">{venue.city.name}</td>
              <td className="px-4 py-3">{venue.neighborhood.name}</td>
              <td className="px-4 py-3">{venue.status}</td>
              <td className="px-4 py-3">
                <EditLink href={`/admin/estabelecimentos/${venue.id}`} />
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
}
