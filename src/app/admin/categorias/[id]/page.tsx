import { notFound } from "next/navigation";
import { CategoryForm } from "@/components/admin/basic-forms";
import { PageHeader } from "@/components/admin/admin-ui";
import { saveCategory } from "@/features/admin/catalog-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function EditCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = await getPrisma().category.findUnique({ where: { id } });
  if (!item) notFound();
  return (
    <>
      <PageHeader
        title={`Editar ${item.name}`}
        description="Visualizacao e edicao da categoria."
      />
      <CategoryForm action={saveCategory.bind(null, id)} record={item} />
    </>
  );
}
