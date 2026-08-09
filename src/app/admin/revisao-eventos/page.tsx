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

export default async function ReviewQueue({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; duplicate?: string }>;
}) {
  const p = await searchParams;
  const drafts = await getPrisma().importedEventDraft.findMany({
    where: {
      ...(p.status
        ? { status: p.status as "PENDING_REVIEW" }
        : { status: { in: ["PENDING_REVIEW", "POSSIBLE_DUPLICATE"] } }),
      ...(p.q
        ? {
            OR: [
              { venue: { name: { contains: p.q, mode: "insensitive" } } },
              {
                submittedBy: {
                  OR: [
                    { name: { contains: p.q, mode: "insensitive" } },
                    { email: { contains: p.q, mode: "insensitive" } },
                  ],
                },
              },
            ],
          }
        : {}),
      ...(p.duplicate === "true" ? { duplicateEventId: { not: null } } : {}),
    },
    include: { venue: true, submittedBy: true, agendaSource: true },
    orderBy: { submittedAt: "asc" },
    take: 100,
  });
  return (
    <>
      <PageHeader
        title="Revisão de eventos"
        description="Fila única de submissões de parceiros e importações CSV."
      />
      <form className="mb-6 flex flex-wrap items-end gap-3">
        <Field
          label="Responsável ou estabelecimento"
          name="q"
          defaultValue={p.q}
        />
        <SelectField label="Estado" name="status" defaultValue={p.status}>
          <option value="">Pendentes</option>
          {[
            "PENDING_REVIEW",
            "POSSIBLE_DUPLICATE",
            "NEEDS_CORRECTION",
            "REJECTED",
            "PUBLISHED",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </SelectField>
        <SelectField
          label="Duplicidade"
          name="duplicate"
          defaultValue={p.duplicate}
        >
          <option value="">Todos</option>
          <option value="true">Com candidato</option>
        </SelectField>
        <SubmitButton label="Filtrar" />
      </form>
      {drafts.length ? (
        <AdminTable
          headers={[
            "Evento",
            "Estabelecimento",
            "Origem",
            "Enviado por",
            "Estado",
            "Ação",
          ]}
        >
          {drafts.map((d) => (
            <tr key={d.id}>
              <td className="px-4 py-3">{d.title}</td>
              <td className="px-4 py-3">{d.venue?.name}</td>
              <td className="px-4 py-3">{d.agendaSource.type}</td>
              <td className="px-4 py-3">
                {d.submittedBy?.name ?? d.submittedBy?.email ?? "Administração"}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={d.status} />
              </td>
              <td className="px-4 py-3">
                <Link
                  className="text-orange-400"
                  href={`/admin/revisao-eventos/${d.id}`}
                >
                  Revisar
                </Link>
              </td>
            </tr>
          ))}
        </AdminTable>
      ) : (
        <EmptyState>Nenhum rascunho na fila.</EmptyState>
      )}
    </>
  );
}
