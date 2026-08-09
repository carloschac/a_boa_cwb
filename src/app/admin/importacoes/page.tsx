import Link from "next/link";
import {
  AdminTable,
  EmptyState,
  PageHeader,
} from "@/components/admin/admin-ui";
import { StatusBadge } from "@/components/partner/partner-ui";
import { getPrisma } from "@/lib/db/prisma";
export const dynamic = "force-dynamic";

export default async function ImportsPage() {
  const imports = await getPrisma().csvImport.findMany({
    include: { uploadedBy: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return (
    <>
      <PageHeader
        title="Importações CSV"
        description="Histórico de uploads e rascunhos criados."
      />
      <Link
        className="mb-6 inline-flex rounded-md bg-orange-500 px-4 py-2 font-semibold text-neutral-950"
        href="/admin/importacoes/nova"
      >
        Nova importação
      </Link>
      {imports.length ? (
        <AdminTable
          headers={[
            "Arquivo",
            "Responsável",
            "Upload",
            "Estado",
            "Linhas",
            "Resultado",
            "Confirmação",
          ]}
        >
          {imports.map((i) => (
            <tr key={i.id}>
              <td className="px-4 py-3">
                <Link
                  className="text-orange-400"
                  href={`/admin/importacoes/${i.id}`}
                >
                  {i.originalFileName}
                </Link>
              </td>
              <td className="px-4 py-3">
                {i.uploadedBy.name ?? i.uploadedBy.email}
              </td>
              <td className="px-4 py-3">
                {i.uploadedAt.toLocaleString("pt-BR")}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={i.status} />
              </td>
              <td className="px-4 py-3">
                {i.totalRows} · {i.validRows} válidas · {i.invalidRows}{" "}
                inválidas · {i.duplicateRows} duplicadas
              </td>
              <td className="px-4 py-3">{i.draftsCreated} rascunhos</td>
              <td className="px-4 py-3">
                {i.confirmedAt?.toLocaleString("pt-BR") ?? "—"}
              </td>
            </tr>
          ))}
        </AdminTable>
      ) : (
        <EmptyState>Nenhuma importação realizada.</EmptyState>
      )}
    </>
  );
}
