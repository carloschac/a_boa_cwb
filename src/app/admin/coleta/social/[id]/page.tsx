import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { AdminTable, Feedback, PageHeader } from "@/components/admin/admin-ui";
import { SocialAnalyzeControl, SocialCreateDraftsControl } from "@/components/admin/social-import-actions";
import { SocialImportAutoRefresh } from "@/components/admin/social-import-auto-refresh";
import { SocialImportProgress } from "@/components/admin/social-import-progress";
import { SocialDebugPanel } from "@/components/admin/social-debug-panel";
import { SonnetReprocessControl } from "@/components/admin/sonnet-reprocess-control";
import { SocialWarningGroups } from "@/components/admin/social-warning-groups";
import { discardSocialImport, editSocialCandidate, rejectSocialImportEvent } from "@/features/discovery/social/admin-actions";
import { buildSocialDebugText, isSocialDebugEnabled } from "@/features/discovery/social/debug";
import { formatSocialEstimatedCost, socialImportProgress, socialImportStatusLabel } from "@/features/discovery/social/presentation";
import { selectSocialModel, socialAnalysisModeSchema } from "@/features/discovery/social/routing";
import { socialModelId } from "@/features/discovery/social/model-config";
import type { SocialWarningSeverity } from "@/features/discovery/social/editorial-validation";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export default async function SocialImportDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ success?: string }> }) {
  const { id } = await params;
  const { success } = await searchParams;
  const db = getPrisma();
  const [item, venues] = await Promise.all([
    db.socialPostImport.findUnique({ where: { id }, include: {
      venue: true,
      slides: { orderBy: { position: "asc" } },
      venueCandidates: { include: { possibleMatchVenue: true } },
      extractionRuns: { orderBy: { createdAt: "desc" }, take: 10 },
      events: { include: { candidate: { include: { fields: true, draft: true, mediaCandidates: true } } }, orderBy: { createdAt: "asc" } },
    } }),
    db.venue.findMany({ where: { status: { not: "ARCHIVED" } }, orderBy: { name: "asc" }, take: 500 }),
  ]);
  if (!item) notFound();

  const analysis = analysisSummary(item.analysisSummary);
  const predicted = selectSocialModel({ mode: analysis.analysisMode, texts: [item.caption, ...item.slides.map((slide) => slide.rawText)], expectedEventCount: analysis.expectedEventCount });
  const latestRun = item.extractionRuns[0] ?? null;
  const active = item.status === "PROCESSING" || latestRun?.status === "PENDING" || latestRun?.status === "RUNNING";
  const hasResults = item.extractionRuns.length > 0;
  const canCreateDrafts = item.events.some((event) => !event.candidate.draftId && !event.rejectedAt);
  const debugText = isSocialDebugEnabled() ? buildSocialDebugText({
    import: { id: item.id, status: item.status, profileHandle: item.profileHandle, postUrl: item.postUrl, analysisMode: analysis.analysisMode, predictedModel: socialModelId(predicted.tier), effectiveModel: analysis.model, updatedAt: item.updatedAt, processedAt: item.processedAt },
    routing: { predicted, reason: analysis.routingReason, reprocessingRecommended: analysis.reprocessingRecommended, reasons: analysis.reprocessingReasons },
    slides: item.slides.map((slide) => ({ id: slide.id, position: slide.position, type: slide.type, confidence: slide.classificationConfidence, width: slide.width, height: slide.height, rawText: slide.rawText })),
    events: item.events.map((event) => ({ id: event.id, rejectedAt: event.rejectedAt, extraction: event.extractionPayload, normalized: event.reconciledPayload, candidate: { id: event.candidate.id, status: event.candidate.status, confidence: event.candidate.overallConfidence, secondCheckStatus: event.candidate.secondCheckStatus, fields: event.candidate.fields, draftId: event.candidate.draftId } })),
    editorial: { reviewStatus: analysis.reviewStatus, canBulkApprove: analysis.canBulkApprove, warnings: analysis.warnings },
    runs: item.extractionRuns.map((run) => ({ id: run.id, provider: run.provider, model: run.model, status: run.status, promptVersion: run.promptVersion, stopReason: run.stopReason, requestId: run.requestId, durationMs: run.durationMs, inputTokens: run.inputTokens, outputTokens: run.outputTokens, cacheReadTokens: run.cacheReadTokens, cacheCreationTokens: run.cacheCreationTokens, estimatedCostUsd: run.estimatedCostUsd?.toString() ?? null, result: run.result, errorMessage: run.errorMessage })),
  }) : null;

  return <>
    <PageHeader title={`Importação de ${item.profileHandle}`} description="Revise a extração antes de criar drafts. Nenhum dado é publicado automaticamente." />
    <Feedback success={success} error={item.errorMessage ?? undefined} warning={item.warningMessage ?? undefined} />
    <SocialImportAutoRefresh active={active} />

    <section className="mb-6 rounded-xl border border-neutral-800 bg-neutral-950/30 p-5" aria-labelledby="resumo-importacao">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold" id="resumo-importacao">Resumo</h2><p className="mt-1 text-sm text-neutral-400">Última atualização: {formatInTimeZone(item.updatedAt, "America/Sao_Paulo", "dd/MM/yyyy 'às' HH:mm:ss")}</p></div><span className="rounded-full border border-orange-500/50 bg-orange-500/10 px-3 py-1 text-sm text-orange-200">{socialImportStatusLabel(item.status)}</span></div>
      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <Summary label="Perfil" value={item.profileHandle} />
        <Summary label="Post" value={<a className="break-all text-orange-400 hover:text-orange-300" href={item.postUrl} rel="noreferrer" target="_blank">Abrir publicação</a>} />
        <Summary label="Conteúdo" value={`${item.slides.length} slide(s) · ${item.events.length} evento(s)`} />
        <Summary label="Modelo" value={analysis.model ?? `${socialModelId(predicted.tier)} (previsto)`} />
      </dl>
    </section>

    <section className="mb-6 rounded-xl border border-neutral-800 p-5"><h2 className="mb-4 text-lg font-semibold">Andamento</h2><SocialImportProgress currentStep={socialImportProgress(item.status, hasResults)} /></section>

    <section className="mb-8 rounded-xl border border-neutral-800 p-5" aria-labelledby="acoes-importacao">
      <h2 className="text-lg font-semibold" id="acoes-importacao">Ações</h2>
      <p className="mb-4 mt-1 text-sm text-neutral-400">Modelo previsto: {socialModelId(predicted.tier)}. {predicted.reason}</p>
      <div className="flex flex-wrap items-start gap-3">
        {!hasResults && !active && <SocialAnalyzeControl importId={item.id} defaultMode={analysis.analysisMode} expectedEventCount={analysis.expectedEventCount} initialText={item.caption ?? ""} />}
        {active && <button className="rounded-lg bg-orange-500 px-4 py-2 font-medium text-neutral-950 opacity-60" disabled type="button">Analisando...</button>}
        {hasResults && canCreateDrafts && !active && <SocialCreateDraftsControl importId={item.id} />}
        {hasResults && !active && <SocialAnalyzeControl importId={item.id} defaultMode={analysis.analysisMode} expectedEventCount={analysis.expectedEventCount} initialText={item.caption ?? ""} reprocess />}
        {analysis.reprocessingRecommended && !active && <SonnetReprocessControl importId={item.id} />}
      </div>
      <div className="mt-5 border-t border-red-950 pt-4"><form action={discardSocialImport}><input name="importId" type="hidden" value={item.id} /><button className="rounded-lg border border-red-800 px-4 py-2 text-sm text-red-300 hover:bg-red-950/40 focus-visible:ring-2 focus-visible:ring-red-500" type="submit">Descartar importação</button></form></div>
    </section>

    <section className="mb-8"><h2 className="mb-3 text-xl font-semibold">Slides</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {item.slides.map((slide) => <article className="rounded-xl border border-neutral-800 p-3" key={slide.id}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="aspect-square w-full rounded-lg bg-neutral-950 object-contain" src={`/admin/coleta/social/media/${slide.id}`} alt={`Slide ${slide.position + 1}`} />
        <h3 className="mt-3 font-medium">Slide {slide.position + 1} · {slide.type}</h3><p className="text-xs text-neutral-400">{slide.classificationConfidence}% · {slide.width}×{slide.height}</p>
        {slide.rawText && <details className="mt-2 text-xs"><summary className="cursor-pointer">Texto extraído</summary><p className="mt-2 whitespace-pre-wrap text-neutral-400">{slide.rawText}</p></details>}
      </article>)}
    </div></section>

    <section className="mb-8"><h2 className="mb-3 text-xl font-semibold">Candidato de estabelecimento</h2>{item.venueCandidates.length ? item.venueCandidates.map((venue) => <div className="rounded-xl border border-neutral-800 p-4" key={venue.id}><strong>{venue.name}</strong><p className="text-sm text-neutral-400">{venue.address ?? "Endereço não confirmado"} · {venue.confidence}% · {venue.status}</p><p className="text-sm">Possível correspondência: {venue.possibleMatchVenue?.name ?? "nenhuma"}</p></div>) : <p className="rounded-xl border border-dashed border-neutral-800 p-5 text-sm text-neutral-400">Nenhum candidato de estabelecimento.</p>}</section>

    <section className="mb-8"><h2 className="text-xl font-semibold">Alertas editoriais</h2><p className="mt-1 text-sm text-neutral-400">{analysis.canBulkApprove ? "Nenhum bloqueio crítico identificado." : "Aprovação em lote bloqueada. Corrija ou confirme manualmente os dados."}</p>{analysis.reprocessingReasons.length > 0 && <ul className="mt-3 list-disc pl-5 text-sm text-amber-300">{analysis.reprocessingReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}<SocialWarningGroups warnings={analysis.warnings} /></section>

    <section className="mb-8"><h2 className="mb-3 text-xl font-semibold">Eventos encontrados</h2>
      {item.events.length ? item.events.map((event) => <article className="mb-5 rounded-xl border border-neutral-800 p-5" key={event.id}>
        <div className="flex flex-wrap justify-between gap-3"><div><h3 className="text-lg font-semibold">{event.candidate.title ?? "Título não encontrado"}</h3><p className="text-sm text-neutral-400">{event.candidate.status} · {event.candidate.overallConfidence}% · segunda verificação {event.candidate.secondCheckStatus}</p></div>{event.candidate.draft && <Link className="text-orange-400" href={`/admin/revisao-eventos/${event.candidate.draft.id}`}>Abrir draft</Link>}</div>
        <p className="mt-3 text-sm">Abertura: {event.candidate.startAt?.toLocaleString("pt-BR") ?? "ambígua"} · Encerramento: {event.candidate.endAt?.toLocaleString("pt-BR") ?? "não encontrado"}</p>
        <details className="my-4 rounded-lg border border-neutral-800 p-4"><summary className="cursor-pointer font-medium">Valores brutos, normalizações e reconciliação</summary><div className="mt-3 grid gap-3">{extractionAuditRows(event.extractionPayload).map((field) => <div className="rounded border border-neutral-800 p-3 text-xs" key={field.name}><p><strong>{field.name}</strong> · {field.status} · {field.confidence}%</p><p><strong>Bruto:</strong> {field.raw}</p><p><strong>Editorial:</strong> {field.editorial}</p><p><strong>Motivo:</strong> {field.reason || "Sem normalização adicional"}</p><p><strong>Evidência:</strong> {field.evidence || "—"}</p><p><strong>Slides internos:</strong> {field.slideIndexes || "—"}</p></div>)}<pre className="overflow-x-auto rounded bg-neutral-950 p-3 text-xs">{JSON.stringify(event.reconciledPayload, null, 2)}</pre></div></details>
        {!event.candidate.draftId && !event.rejectedAt && <CandidateEditForm item={item} event={event} venues={venues} />}
        <AdminTable headers={["Campo", "Valor", "Status", "Confiança", "Evidência"]}>{event.candidate.fields.map((field) => <tr key={field.id}><td className="px-4 py-3">{field.fieldName}</td><td className="max-w-xs truncate px-4 py-3">{JSON.stringify(field.value)}</td><td className="px-4 py-3">{field.status}</td><td className="px-4 py-3">{field.confidence}%</td><td className="max-w-md px-4 py-3 text-xs text-neutral-400">{field.evidence ?? "—"}</td></tr>)}</AdminTable>
        {!event.rejectedAt && !event.candidate.draftId && <form action={rejectSocialImportEvent} className="mt-3"><input name="importId" type="hidden" value={item.id} /><input name="socialPostEventId" type="hidden" value={event.id} /><button className="text-sm text-red-300" type="submit">Rejeitar evento</button></form>}
      </article>) : <p className="rounded-xl border border-dashed border-neutral-700 p-8 text-center text-neutral-400">A análise ainda não encontrou eventos.</p>}
    </section>

    <section className="mb-8"><h2 className="mb-3 text-xl font-semibold">Auditoria técnica</h2>{item.extractionRuns.length ? item.extractionRuns.map((run) => <div className="mb-3 rounded-xl border border-neutral-800 p-4 text-sm" key={run.id}><strong>{run.provider} · {run.model} · {run.promptVersion}</strong><p className="text-neutral-400">{run.status} · {run.durationMs ?? "—"} ms · tokens {run.inputTokens ?? 0}/{run.outputTokens ?? 0} · {formatSocialEstimatedCost(run.estimatedCostUsd)}</p>{run.errorMessage && <p className="text-red-300">{run.errorMessage}</p>}</div>) : <p className="text-sm text-neutral-400">Nenhuma execução registrada.</p>}{debugText && <div className="mt-4"><SocialDebugPanel debugText={debugText} /></div>}</section>
  </>;
}

function Summary({ label, value }: { label: string; value: ReactNode }) { return <div><dt className="text-neutral-500">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>; }

type CandidateEditProps = {
  item: { id: string; slides: Array<{ id: string; position: number; type: string }> };
  event: { candidate: { id: string; title: string | null; venueId: string | null; startAt: Date | null; lastEntryAt: Date | null; endAt: Date | null; mediaCandidates: Array<{ socialPostSlideId: string | null }> } };
  venues: Array<{ id: string; name: string }>;
};

function CandidateEditForm({ item, event, venues }: CandidateEditProps) {
  return <details className="my-4 rounded-lg border border-neutral-800 p-4"><summary className="cursor-pointer font-medium">Editar antes de criar draft</summary><form action={editSocialCandidate} className="mt-4 grid gap-3 sm:grid-cols-2"><input name="importId" type="hidden" value={item.id} /><input name="candidateId" type="hidden" value={event.candidate.id} /><label className="grid gap-1 text-sm">Título<input className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2" name="title" required defaultValue={event.candidate.title ?? ""} /></label><label className="grid gap-1 text-sm">Estabelecimento<select className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2" name="venueId" defaultValue={event.candidate.venueId ?? ""}><option value="">Manter candidato de estabelecimento</option>{venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}</select></label>{[["startAt", "Abertura", event.candidate.startAt], ["lastEntryAt", "Última entrada", event.candidate.lastEntryAt], ["endAt", "Encerramento", event.candidate.endAt]].map(([name, label, value]) => <label className="grid gap-1 text-sm" key={String(name)}>{String(label)}<input className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2" name={String(name)} type="datetime-local" defaultValue={value instanceof Date ? formatInTimeZone(value, "America/Sao_Paulo", "yyyy-MM-dd'T'HH:mm") : ""} /></label>)}<label className="grid gap-1 text-sm">Slide de capa<select className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2" name="coverSlideId" defaultValue={event.candidate.mediaCandidates[0]?.socialPostSlideId ?? ""}><option value="">Sem alteração</option>{item.slides.map((slide) => <option key={slide.id} value={slide.id}>Slide {slide.position + 1} · {slide.type}</option>)}</select></label><div className="sm:col-span-2"><button className="rounded border border-orange-500 px-4 py-2 text-orange-300" type="submit">Salvar correções</button></div></form></details>;
}

function extractionAuditRows(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([name, item]) => {
    if (!item || typeof item !== "object" || Array.isArray(item) || !("status" in item)) return [];
    const field = item as Record<string, unknown>;
    return [{ name, status: typeof field.status === "string" ? field.status : "—", confidence: typeof field.confidence === "number" ? field.confidence : 0, raw: JSON.stringify(field.rawValue ?? field.value ?? null), editorial: JSON.stringify(field.value ?? null), reason: typeof field.normalizationReason === "string" ? field.normalizationReason : "", evidence: typeof field.evidence === "string" ? field.evidence : "", slideIndexes: Array.isArray(field.slideIndexes) ? field.slideIndexes.join(", ") : "" }];
  });
}

function analysisSummary(value: unknown) {
  const record = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const mode = socialAnalysisModeSchema.safeParse(record.analysisMode);
  return { analysisMode: mode.success ? mode.data : "AUTO" as const, expectedEventCount: typeof record.expectedEventCount === "number" ? record.expectedEventCount : null, model: typeof record.model === "string" ? record.model : null, routingReason: typeof record.routingReason === "string" ? record.routingReason : null, reviewStatus: typeof record.reviewStatus === "string" ? record.reviewStatus : null, canBulkApprove: record.canBulkApprove !== false, reprocessingRecommended: record.reprocessingRecommended === true, reprocessingReasons: Array.isArray(record.reprocessingReasons) ? record.reprocessingReasons.filter((item): item is string => typeof item === "string") : [], warnings: Array.isArray(record.warnings) ? record.warnings.flatMap((item) => { if (!item || typeof item !== "object" || Array.isArray(item)) return []; const warning = item as Record<string, unknown>; const severity = warning.severity === "CRITICAL" || warning.severity === "REVIEW" || warning.severity === "INFO" ? warning.severity : null; return severity && typeof warning.code === "string" && typeof warning.message === "string" ? [{ severity: severity as SocialWarningSeverity, code: warning.code, message: warning.message, eventId: typeof warning.eventId === "string" ? warning.eventId : null, field: typeof warning.field === "string" ? warning.field : null }] : []; }) : [] };
}
