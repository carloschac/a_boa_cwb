import Link from "next/link";
import { AdminTable, EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export default async function CrawlRunsPage() {
  const [workerRuns, crawlRuns] = await Promise.all([
    getPrisma().workerRun.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    getPrisma().crawlRun.findMany({ include: { agendaSource: { select: { name: true, requiresBrowser: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  return <>
    <PageHeader title="Execuções" description="Histórico operacional do worker e das coletas por fonte." />
    <h2 className="mb-3 text-lg font-semibold">Worker</h2>
    {workerRuns.length ? <AdminTable headers={["Data", "Job", "Status", "Fontes", "Sucessos/falhas", "Candidatos", "Duração"]}>
      {workerRuns.map((item) => <tr key={item.id}><td className="px-4 py-3">{item.createdAt.toLocaleString("pt-BR")}</td><td className="px-4 py-3">{item.jobType}</td><td className="px-4 py-3"><Status value={item.status} /></td><td className="px-4 py-3">{item.sourcesExecuted}/{item.sourcesEvaluated}</td><td className="px-4 py-3">{item.successes}/{item.failures}</td><td className="px-4 py-3">{item.candidatesDiscovered}</td><td className="px-4 py-3">{duration(item.durationMs)}</td></tr>)}
    </AdminTable> : <EmptyState>Nenhuma execução do worker registrada.</EmptyState>}
    <h2 className="mt-10 mb-3 text-lg font-semibold">Coletas</h2>
    {crawlRuns.length ? <AdminTable headers={["Data", "Fonte", "Status", "Modo", "Páginas", "Candidatos", "Drafts", "Duração", "Ações"]}>
      {crawlRuns.map((item) => <tr key={item.id}><td className="px-4 py-3">{item.createdAt.toLocaleString("pt-BR")}</td><td className="px-4 py-3">{item.agendaSource?.name ?? "Lote"}</td><td className="px-4 py-3"><Status value={item.status} /></td><td className="px-4 py-3">{item.agendaSource?.requiresBrowser ? "Browser" : "HTTP"}{item.dryRun ? " · dry-run" : ""}</td><td className="px-4 py-3">{item.pagesFetched}/{item.pagesAttempted}</td><td className="px-4 py-3">{item.candidatesFound}</td><td className="px-4 py-3">{item.draftsCreated}</td><td className="px-4 py-3">{durationBetween(item.startedAt, item.completedAt)}</td><td className="px-4 py-3"><Link className="text-orange-400 hover:text-orange-300" href={`/admin/coleta/execucoes/${item.id}`}>Detalhes</Link></td></tr>)}
    </AdminTable> : <EmptyState>Nenhuma coleta registrada.</EmptyState>}
  </>;
}

function Status({ value }: { value: string }) {
  const tone = value === "COMPLETED" ? "bg-emerald-950 text-emerald-300" : value === "FAILED" ? "bg-red-950 text-red-300" : value === "PARTIAL" ? "bg-amber-950 text-amber-300" : "bg-neutral-800 text-neutral-300";
  return <span className={`rounded-full px-2 py-1 text-xs ${tone}`}>{value}</span>;
}
function duration(value: number | null) { return value === null ? "—" : `${(value / 1_000).toFixed(1)}s`; }
function durationBetween(start: Date | null, end: Date | null) { return start && end ? duration(end.getTime() - start.getTime()) : "—"; }
