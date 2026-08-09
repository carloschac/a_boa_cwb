import { notFound } from "next/navigation";
import { CityForm } from "@/components/admin/basic-forms";
import { PageHeader } from "@/components/admin/admin-ui";
import { saveCity } from "@/features/admin/catalog-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function EditCityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const city = await getPrisma().city.findUnique({ where: { id } });
  if (!city) notFound();
  return (
    <>
      <PageHeader
        title={`Editar ${city.name}`}
        description={`Slug: ${city.slug}`}
      />
      <CityForm action={saveCity.bind(null, id)} record={city} />
    </>
  );
}
