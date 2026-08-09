import { notFound } from "next/navigation";
import { TagForm } from "@/components/admin/basic-forms";
import { PageHeader } from "@/components/admin/admin-ui";
import { saveTag } from "@/features/admin/catalog-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function EditTagPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = await getPrisma().tag.findUnique({ where: { id } });
  if (!item) notFound();
  return (
    <>
      <PageHeader
        title={`Editar ${item.name}`}
        description="Visualizacao e edicao da tag."
      />
      <TagForm action={saveTag.bind(null, id)} record={item} />
    </>
  );
}
