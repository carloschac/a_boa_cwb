import { notFound } from "next/navigation";
import { NeighborhoodForm } from "@/components/admin/basic-forms";
import { PageHeader } from "@/components/admin/admin-ui";
import { saveNeighborhood } from "@/features/admin/catalog-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function EditNeighborhoodPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = getPrisma();
  const [item, cities] = await Promise.all([
    db.neighborhood.findUnique({ where: { id } }),
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  if (!item) notFound();
  return (
    <>
      <PageHeader
        title={`Editar ${item.name}`}
        description="Visualizacao e edicao do bairro."
      />
      <NeighborhoodForm
        action={saveNeighborhood.bind(null, id)}
        cities={cities}
        record={item}
      />
    </>
  );
}
