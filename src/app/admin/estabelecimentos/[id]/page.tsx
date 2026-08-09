import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/admin-ui";
import { VenueForm } from "@/components/admin/catalog-forms";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function EditVenuePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = getPrisma();
  const [record, cities, neighborhoods, categories, brands, tags] =
    await Promise.all([
    db.venue.findUnique({ where: { id }, include: { tags: true } }),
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
  if (!record) notFound();
  return (
    <>
      <PageHeader
        title={`Editar ${record.name}`}
        description={`Slug: ${record.slug}`}
      />
      <VenueForm
        id={id}
        cities={cities}
        neighborhoods={neighborhoods}
        categories={categories}
        brands={brands}
        tags={tags}
        record={{ ...record, latitude: record.latitude?.toString() ?? null, longitude: record.longitude?.toString() ?? null }}
      />
    </>
  );
}
