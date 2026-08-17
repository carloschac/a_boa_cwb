import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminTable, PageHeader } from "@/components/admin/admin-ui";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function CrawlRunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = await getPrisma().crawlRun.findUnique({ where: { id }, include: { agendaSource: true, discoveredUrls: true, candidates: true } });
  if (!run) notFound();
  const duration = run.startedAt && run.completedAt ? `${((run.completedAt.getTime() - run.startedAt.getTime()) / 1_000).toFixed(1)}s` : "—";
  return <>
    <PageHeader title={`Execução ${run.id.slice(-8)}`} description={`${run.status} · ${run.createdAt.toLocaleString("pt-BR")}`} />
    <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">{[["Fonte", run.agendaSource?.name ?? "Lote"], ["Modo", run.agendaSource?.requiresBrowser ? "Browser" : "HTTP"], ["Duração", duration], ["Páginas", `${run.pagesFetched}/${run.pagesAttempted}`], ["Candidatos", run.candidatesFound], ["Drafts", run.draftsCreated]].map(([label, value]) => <div className="rounded-xl border border-neutral-800 p-4" key={String(label)}><strong>{value}</strong><div className="text-sm text-neutral-400">{label}</div></div>)}</div>
    {run.errorMessage ? <p className="mb-6 rounded-xl border border-red-900 bg-red-950/40 p-4 text-sm text-red-200">{run.errorMessage}</p> : null}
    <AdminTable headers={["URL", "Status", "HTTP", "Candidatos"]}>{run.discoveredUrls.map((url) => <tr key={url.id}><td className="max-w-md truncate px-4 py-3">{url.canonicalUrl}</td><td className="px-4 py-3">{url.status}</td><td className="px-4 py-3">{url.httpStatus ?? "—"}</td><td className="px-4 py-3">{run.candidates.filter((candidate) => candidate.canonicalUrl === url.canonicalUrl).map((candidate) => <Link className="mr-2 text-orange-400" href={`/admin/coleta/candidatos/${candidate.id}`} key={candidate.id}>{candidate.title ?? candidate.id.slice(-6)}</Link>)}</td></tr>)}</AdminTable>
  </>;
}
