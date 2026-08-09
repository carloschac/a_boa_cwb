import { notFound } from "next/navigation";
import { Feedback, PageHeader } from "@/components/admin/admin-ui";
import { DraftForm } from "@/components/partner/draft-form";
import { Card, StatusBadge } from "@/components/partner/partner-ui";
import { requireVenueMembership } from "@/features/partner/authorization";
import { getPrisma } from "@/lib/db/prisma";
export default async function DraftPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ success?: string }>;
}) {
  const [{ id }, p] = await Promise.all([params, searchParams]);
  const draft = await getPrisma().importedEventDraft.findUnique({
    where: { id },
    include: { venue: true, history: { orderBy: { createdAt: "desc" } } },
  });
  if (!draft?.venueId) notFound();
  await requireVenueMembership(draft.venueId);
  const editable = ["DRAFT", "NEEDS_CORRECTION"].includes(draft.status);
  const tags = editable
    ? await getPrisma().tag.findMany({
        where: { active: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
    : [];
  return (
    <>
      <PageHeader
        title={draft.title}
        description={draft.venue?.name ?? "Submissão"}
      />
      <Feedback success={p.success} />
      <div className="mb-6 flex items-center gap-3">
        <StatusBadge status={draft.status} />
        {draft.reviewNotes && (
          <p className="text-sm text-amber-300">Retorno: {draft.reviewNotes}</p>
        )}
      </div>
      {editable ? (
        <DraftForm
          venueId={draft.venueId}
          editorialDraftId={id}
          tags={tags}
          draft={{ title: draft.title, description: draft.description, startAt: draft.startAt, endAt: draft.endAt, lastEntryAt: draft.lastEntryAt, hasOpenBar: draft.hasOpenBar, openBarDescription: draft.openBarDescription, openBarStartAt: draft.openBarStartAt, openBarEndAt: draft.openBarEndAt, timezone: draft.timezone, priceMin: draft.priceMin?.toString() ?? null, priceMax: draft.priceMax?.toString() ?? null, isFree: draft.isFree, externalUrl: draft.externalUrl, sourceUrl: draft.sourceUrl, partnerNotes: draft.partnerNotes, tagData: draft.tagData }}
        />
      ) : (
        <Card>
          <p className="text-neutral-300">
            Este rascunho está bloqueado para edição durante ou após a revisão.
          </p>
          <dl className="mt-4 grid gap-2 text-sm">
            <div>
              <dt className="text-neutral-500">Abertura</dt>
              <dd>{draft.startAt?.toLocaleString("pt-BR")}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Limite de entrada</dt>
              <dd>{draft.lastEntryAt?.toLocaleString("pt-BR") ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Encerramento</dt>
              <dd>{draft.endAt?.toLocaleString("pt-BR") ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Open bar</dt>
              <dd>
                {draft.hasOpenBar
                  ? draft.openBarDescription ?? "Sim"
                  : "Não"}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-500">Observações</dt>
              <dd>{draft.partnerNotes ?? "—"}</dd>
            </div>
          </dl>
        </Card>
      )}
      <h2 className="mt-8 mb-3 text-xl font-bold">Histórico</h2>
      <div className="space-y-2">
        {draft.history.map((h) => (
          <p
            className="rounded-lg border border-neutral-800 p-3 text-sm"
            key={h.id}
          >
            {h.createdAt.toLocaleString("pt-BR")} · {h.action}{" "}
            {h.reason && `· ${h.reason}`}
          </p>
        ))}
      </div>
    </>
  );
}
