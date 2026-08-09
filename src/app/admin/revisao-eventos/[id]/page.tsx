import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, PageHeader, TextArea } from "@/components/admin/admin-ui";
import { OpenBarFields } from "@/components/events/open-bar-fields";
import { AdminReviewEventForm } from "@/components/admin/review-event-form";
import { Card, StatusBadge } from "@/components/partner/partner-ui";
import {
  approveDraft,
  editDraftOperationalTimes,
  reviewDraft,
} from "@/features/partner/actions";
import { editCsvDraft } from "@/features/csv-import/actions";
import { getPrisma } from "@/lib/db/prisma";
export default async function ReviewDraftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const d = await getPrisma().importedEventDraft.findUnique({
    where: { id },
    include: {
      venue: true,
      submittedBy: true,
      agendaSource: true,
      duplicateEvent: true,
      history: { include: { actor: true }, orderBy: { createdAt: "desc" } },
      reviewedBy: true,
    },
  });
  if (!d) notFound();
  const local = (value: Date | null) =>
    value
      ? new Intl.DateTimeFormat("sv-SE", {
          timeZone: d.timezone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
          .format(value)
          .replace(" ", "T")
      : "";
  return (
    <>
      <PageHeader
        title={d.title}
        description={`${d.venue?.name} · ${d.submittedBy?.name ?? d.submittedBy?.email}`}
      />
      {d.venue && d.venue.status !== "PUBLISHED" && (
        <div
          className="mb-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100"
          role="status"
        >
          <p className="font-semibold">
            Este evento não aparecerá nas páginas públicas.
          </p>
          <p className="mt-1 text-amber-200/80">
            O estabelecimento {d.venue.name} está com status {d.venue.status}.
            A publicação pública exige que o evento e o estabelecimento estejam
            publicados.
          </p>
          <Link
            className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-amber-400/50 px-3 py-2 font-medium transition hover:bg-amber-400/10 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none"
            href={`/admin/estabelecimentos/${d.venue.id}`}
          >
            Revisar estabelecimento
          </Link>
        </div>
      )}
      <Card>
        <div className="flex justify-between">
          <StatusBadge status={d.status} />
          <span className="text-sm text-neutral-400">
            Confiança {d.confidence.toString()}
          </span>
        </div>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-neutral-500">Abertura</dt>
            <dd>{d.startAt?.toLocaleString("pt-BR")}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">Limite de entrada</dt>
            <dd>{d.lastEntryAt?.toLocaleString("pt-BR") ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">Encerramento</dt>
            <dd>{d.endAt?.toLocaleString("pt-BR") ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">Open bar</dt>
            <dd>{d.hasOpenBar ? d.openBarDescription ?? "Sim" : "Não"}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">Fonte</dt>
            <dd>{d.agendaSource.name}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">Chave</dt>
            <dd className="text-xs break-all">{d.deduplicationKey}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">Candidato duplicado</dt>
            <dd>{d.duplicateEvent?.title ?? "Nenhum"}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-neutral-500">Observações do parceiro</dt>
            <dd>{d.partnerNotes ?? "—"}</dd>
          </div>
        </dl>
      </Card>
      {["PENDING_REVIEW", "POSSIBLE_DUPLICATE"].includes(d.status) && (
        <div className="mt-6 grid gap-4">
          <AdminReviewEventForm
            id={id}
            draft={{
              venueId: d.venueId!, title: d.title, description: d.description,
              startLocal: local(d.startAt), lastEntryLocal: local(d.lastEntryAt), endLocal: local(d.endAt),
              hasOpenBar: d.hasOpenBar, openBarDescription: d.openBarDescription,
              openBarStartLocal: local(d.openBarStartAt), openBarEndLocal: local(d.openBarEndAt),
              timezone: d.timezone, priceMin: d.priceMin?.toString() ?? null, priceMax: d.priceMax?.toString() ?? null,
              isFree: d.isFree ?? false, externalUrl: d.externalUrl, sourceUrl: d.sourceUrl, partnerNotes: d.partnerNotes,
            }}
          />
          {d && false && <div className="hidden" aria-hidden="true">
          <form
            action={editDraftOperationalTimes.bind(null, id)}
            className="grid gap-3 rounded-2xl border border-neutral-800 p-5 sm:grid-cols-2"
          >
            <Field name="timezone" label="Timezone" defaultValue={d!.timezone} required />
            <Field
              name="startLocal"
              label="Abertura"
              type="datetime-local"
              defaultValue={local(d!.startAt)}
              required
            />
            <Field
              name="lastEntryLocal"
              label="Limite de entrada"
              type="datetime-local"
              defaultValue={local(d!.lastEntryAt)}
            />
            <Field
              name="endLocal"
              label="Encerramento"
              type="datetime-local"
              defaultValue={local(d!.endAt)}
            />
            <OpenBarFields
              defaultChecked={d!.hasOpenBar}
              description={d!.openBarDescription}
              startLocal={local(d!.openBarStartAt)}
              endLocal={local(d!.openBarEndAt)}
            />
            <button className="rounded-lg bg-blue-700 px-4 py-2 sm:col-span-2">
              Salvar horários operacionais
            </button>
          </form>
          {d!.agendaSource.type === "CSV" && (
            <form
              action={editCsvDraft.bind(null, id)}
              className="grid gap-3 rounded-2xl border border-neutral-800 p-5"
            >
              <label className="grid gap-2 text-sm">
                TÃ­tulo
                <input
                  className="rounded-lg border border-neutral-700 bg-neutral-950 p-3"
                  name="title"
                  defaultValue={d!.title}
                  required
                  maxLength={200}
                />
              </label>
              <TextArea
                label="DescriÃ§Ã£o"
                name="description"
                defaultValue={d!.description}
              />
              <button className="rounded-lg bg-blue-700 px-4 py-2">
                Salvar ediÃ§Ã£o administrativa
              </button>
            </form>
          )}
          </div>}
          <form
            action={async () => {
              "use server";
              await approveDraft(id);
            }}
          >
            <button className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold">
              Aprovar como novo e publicar
            </button>
          </form>
          {d.duplicateEventId && (
            <form
              action={async () => {
                "use server";
                await approveDraft(id, d.duplicateEventId!);
              }}
            >
              <button className="rounded-lg border border-emerald-700 px-4 py-2 text-emerald-300">
                Vincular ao evento candidato
              </button>
            </form>
          )}
          <form
            action={async (fd) => {
              "use server";
              const decision = String(fd.get("decision")) as
                | "NEEDS_CORRECTION"
                | "REJECTED";
              await reviewDraft(
                id,
                decision,
                String(fd.get("reason") ?? ""),
                String(fd.get("fields") ?? "")
                  .split(",")
                  .map((v) => v.trim())
                  .filter(Boolean),
              );
            }}
            className="grid gap-3 rounded-2xl border border-neutral-800 p-5"
          >
            <TextArea label="Motivo detalhado" name="reason" required />
            <label className="grid gap-2 text-sm">
              Campos para correção (separados por vírgula)
              <input
                className="rounded-lg border border-neutral-700 bg-neutral-950 p-3"
                name="fields"
              />
            </label>
            <div className="flex gap-3">
              {d.agendaSource.type !== "CSV" && (
                <button
                  className="rounded-lg bg-blue-700 px-4 py-2"
                  name="decision"
                  value="NEEDS_CORRECTION"
                >
                  Devolver para correção
                </button>
              )}
              <button
                className="rounded-lg bg-red-700 px-4 py-2"
                name="decision"
                value="REJECTED"
              >
                Rejeitar
              </button>
            </div>
          </form>
        </div>
      )}
      <h2 className="mt-8 mb-3 text-xl font-bold">Histórico</h2>
      {d.history.map((h) => (
        <p
          className="mb-2 rounded-lg border border-neutral-800 p-3 text-sm"
          key={h.id}
        >
          {h.createdAt.toLocaleString("pt-BR")} · {h.action} ·{" "}
          {h.actor?.name ?? "Sistema"} {h.reason && `· ${h.reason}`}
        </p>
      ))}
    </>
  );
}
