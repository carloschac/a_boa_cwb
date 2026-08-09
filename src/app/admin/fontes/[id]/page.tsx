import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/admin-ui";
import { SourceForm } from "@/components/admin/catalog-forms";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function EditSourcePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = getPrisma();
  const [record, venues] = await Promise.all([
    db.agendaSource.findUnique({ where: { id } }),
    db.venue.findMany({ orderBy: { name: "asc" } }),
  ]);
  if (!record) notFound();
  return (
    <>
      <PageHeader
        title={`Editar ${record.name}`}
        description="Visualizacao e edicao da fonte manual."
      />
      <SourceForm
        id={id}
        venues={venues}
        record={{ ...record, defaultConfidence: record.defaultConfidence.toString() }}
      />
    </>
  );
}
