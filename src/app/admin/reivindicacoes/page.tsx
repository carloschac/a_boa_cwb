import Link from "next/link";
import {
  AdminTable,
  EmptyState,
  Field,
  PageHeader,
  SelectField,
  SubmitButton,
} from "@/components/admin/admin-ui";
import { StatusBadge } from "@/components/partner/partner-ui";
import { getPrisma } from "@/lib/db/prisma";
export default async function AdminClaimsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const p = await searchParams;
  const claims = await getPrisma().venueClaim.findMany({
    where: {
      ...(p.status ? { status: p.status as "PENDING" } : {}),
      ...(p.q
        ? {
            OR: [
              { venue: { name: { contains: p.q, mode: "insensitive" } } },
              {
                claimant: {
                  OR: [
                    { name: { contains: p.q, mode: "insensitive" } },
                    { email: { contains: p.q, mode: "insensitive" } },
                  ],
                },
              },
            ],
          }
        : {}),
    },
    include: { venue: true, claimant: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return (
    <>
      <PageHeader
        title="Reivindicações"
        description="Revise solicitações de representação."
      />
      <form className="mb-6 flex flex-wrap items-end gap-3">
        <Field label="Usuário ou estabelecimento" name="q" defaultValue={p.q} />
        <SelectField label="Estado" name="status" defaultValue={p.status}>
          <option value="">Todos</option>
          {["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </SelectField>
        <SubmitButton label="Filtrar" />
      </form>
      {claims.length ? (
        <AdminTable
          headers={["Estabelecimento", "Solicitante", "Estado", "Data", "Ação"]}
        >
          {claims.map((c) => (
            <tr key={c.id}>
              <td className="px-4 py-3">{c.venue.name}</td>
              <td className="px-4 py-3">
                {c.claimant.name ?? c.claimant.email}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={c.status} />
              </td>
              <td className="px-4 py-3">
                {c.createdAt.toLocaleDateString("pt-BR")}
              </td>
              <td className="px-4 py-3">
                <Link
                  className="text-orange-400"
                  href={`/admin/reivindicacoes/${c.id}`}
                >
                  Revisar
                </Link>
              </td>
            </tr>
          ))}
        </AdminTable>
      ) : (
        <EmptyState>Nenhuma reivindicação.</EmptyState>
      )}
    </>
  );
}
