import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminTable,
  Feedback,
  PageHeader,
  SelectField,
  SubmitButton,
} from "@/components/admin/admin-ui";
import { StatusBadge } from "@/components/partner/partner-ui";
import { ImportSubmitButton } from "@/components/admin/import-submit-button";
import {
  cancelCsvImport,
  confirmCsvImport,
  ignoreCsvRow,
  updateCsvSelection,
} from "@/features/csv-import/actions";
import { safeCsvText } from "@/features/csv-import/domain";
import { getPrisma } from "@/lib/db/prisma";
export const dynamic = "force-dynamic";

export default async function ImportDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    filter?: string;
    success?: string;
    error?: string;
    warning?: string;
  }>;
}) {
  const { id } = await params,
    p = await searchParams;
  const statuses = [
    "VALID",
    "INVALID",
    "POSSIBLE_DUPLICATE",
    "IMPORTED",
    "IGNORED",
  ];
  const rowWhere =
    p.filter === "selected"
      ? { selected: true }
      : statuses.includes(p.filter ?? "")
        ? { status: p.filter as "VALID" }
        : {};
  const item = await getPrisma().csvImport.findUnique({
    where: { id },
    include: {
      uploadedBy: true,
      rows: {
        where: rowWhere,
        include: {
          duplicateEvent: true,
          duplicateDraft: true,
          importedDraft: true,
        },
        orderBy: { rowNumber: "asc" },
        take: 1_000,
      },
    },
  });
  if (!item) notFound();
  const generalErrors = Array.isArray(item.generalErrors)
    ? item.generalErrors.map(String)
    : [];
  return (
    <>
      <PageHeader
        title={item.originalFileName}
        description={`Enviado por ${item.uploadedBy.name ?? item.uploadedBy.email} em ${item.uploadedAt.toLocaleString("pt-BR")}`}
      />
      <Feedback success={p.success} error={p.error} warning={p.warning} />
      <div className="mb-6 grid gap-3 rounded-xl border border-neutral-800 p-4 sm:grid-cols-3">
        <span>
          <b>Estado:</b> <StatusBadge status={item.status} />
        </span>
        <span>
          <b>Linhas:</b> {item.totalRows}
        </span>
        <span>
          <b>Válidas:</b> {item.validRows}
        </span>
        <span>
          <b>Inválidas:</b> {item.invalidRows}
        </span>
        <span>
          <b>Duplicatas:</b> {item.duplicateRows}
        </span>
        <span>
          <b>Selecionadas:</b> {item.selectedRows}
        </span>
        <span>
          <b>Rascunhos:</b> {item.draftsCreated}
        </span>
        <span>
          <b>Arquivo expira:</b>{" "}
          {item.fileExpiresAt.toLocaleDateString("pt-BR")}
        </span>
        <span>
          <b>Hash:</b>{" "}
          <code className="text-xs">{item.fileHash.slice(0, 16)}…</code>
        </span>
      </div>
      {generalErrors.length > 0 && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-red-800 bg-red-950 p-4"
        >
          {generalErrors.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </div>
      )}
      <form className="mb-5 flex flex-wrap items-end gap-3">
        <SelectField
          label="Filtrar linhas"
          name="filter"
          defaultValue={p.filter}
        >
          <option value="">Todas</option>
          <option value="VALID">Válidas</option>
          <option value="INVALID">Inválidas</option>
          <option value="POSSIBLE_DUPLICATE">Possíveis duplicatas</option>
          <option value="selected">Selecionadas</option>
          <option value="IGNORED">Ignoradas</option>
        </SelectField>
        <SubmitButton label="Filtrar" />
      </form>
      {item.rows.length > 0 && (
        <>
          <form id="selection" action={updateCsvSelection.bind(null, id)} />
          <AdminTable
            headers={[
              "Sel.",
              "Linha",
              "Estabelecimento / evento",
              "Agenda",
              "Open bar",
              "Preço",
              "Tags",
              "Classificação",
              "Erros e avisos",
              "Duplicidade",
              "Ação",
            ]}
          >
            {item.rows.map((r) => {
              const raw = r.rawPayload as Record<string, unknown>;
              const messages = [
                ...(Array.isArray(r.validationErrors)
                  ? r.validationErrors.map(String)
                  : []),
                ...(Array.isArray(r.validationWarnings)
                  ? r.validationWarnings.map(String)
                  : []),
              ];
              return (
                <tr key={r.id}>
                  <td className="px-4 py-3">
                    <input
                      aria-label={`Selecionar linha ${r.rowNumber}`}
                      form="selection"
                      name="selected"
                      value={r.id}
                      type="checkbox"
                      defaultChecked={r.selected}
                      disabled={
                        !["VALID", "POSSIBLE_DUPLICATE"].includes(r.status)
                      }
                    />
                  </td>
                  <td className="px-4 py-3">{r.rowNumber}</td>
                  <td className="px-4 py-3">
                    <b>{safeCsvText(raw.venue_slug)}</b>
                    <br />
                    {safeCsvText(raw.title)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="block">
                      Abertura: {safeCsvText(raw.start_date)}{" "}
                      {safeCsvText(raw.start_time)}
                    </span>
                    {Boolean(raw.last_entry_date) && (
                      <span className="block">
                        Limite: {safeCsvText(raw.last_entry_date)}{" "}
                        {safeCsvText(raw.last_entry_time)}
                      </span>
                    )}
                    {Boolean(raw.end_date) && (
                      <span className="block">
                        Encerramento: {safeCsvText(raw.end_date)}{" "}
                        {safeCsvText(raw.end_time)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {String(raw.has_open_bar).toLowerCase() === "true"
                      ? safeCsvText(raw.open_bar_description) || "Sim"
                      : "Não"}
                  </td>
                  <td className="px-4 py-3">
                    {String(raw.is_free).toLowerCase() === "true"
                      ? "Grátis"
                      : safeCsvText(raw.price_min) || "—"}
                  </td>
                  <td className="px-4 py-3">{safeCsvText(raw.tags) || "—"}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-3">
                    {messages.map((e) => (
                      <p key={e}>{safeCsvText(e)}</p>
                    ))}
                  </td>
                  <td className="px-4 py-3">
                    {r.duplicateEvent ? (
                      <Link
                        className="text-orange-400"
                        href={`/admin/eventos/${r.duplicateEvent.id}`}
                      >
                        Evento: {r.duplicateEvent.title}
                      </Link>
                    ) : r.duplicateDraft ? (
                      <Link
                        className="text-orange-400"
                        href={`/admin/revisao-eventos/${r.duplicateDraft.id}`}
                      >
                        Rascunho: {r.duplicateDraft.title}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {r.importedDraft ? (
                      <Link
                        className="text-orange-400"
                        href={`/admin/revisao-eventos/${r.importedDraft.id}`}
                      >
                        Abrir rascunho
                      </Link>
                    ) : (
                      <form action={ignoreCsvRow.bind(null, r.id)}>
                        <button
                          className="text-red-300"
                          disabled={
                            !["VALID", "POSSIBLE_DUPLICATE"].includes(r.status)
                          }
                        >
                          Ignorar
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </AdminTable>
          {item.status === "READY" && (
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                form="selection"
                className="rounded bg-neutral-700 px-4 py-2"
              >
                Salvar seleção
              </button>
              <form action={confirmCsvImport.bind(null, id)}>
                <ImportSubmitButton kind="confirm" />
              </form>
              <form action={cancelCsvImport.bind(null, id)}>
                <ImportSubmitButton kind="cancel" />
              </form>
            </div>
          )}
        </>
      )}
      {item.status === "IMPORTED" && (
        <p className="rounded-xl border border-emerald-800 bg-emerald-950 p-4">
          Importação concluída.{" "}
          <Link className="underline" href="/admin/revisao-eventos">
            Abrir fila de revisão
          </Link>
          .
        </p>
      )}
    </>
  );
}
