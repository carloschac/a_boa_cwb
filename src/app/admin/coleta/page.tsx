import Link from "next/link";
import { PageHeader } from "@/components/admin/admin-ui";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function DiscoveryDashboardPage() {
  const db = getPrisma();
  const [lastRun, lastWorkerRun, activeSources, degradedSources, discovered, fullyVerified, incomplete, conflicts, duplicates, drafts, autoPublished, errors] = await Promise.all([
    db.crawlRun.findFirst({ orderBy: { createdAt: "desc" } }), db.workerRun.findFirst({ orderBy: { createdAt: "desc" } }),
    db.agendaSource.count({ where: { status: "ACTIVE", type: { in: ["OFFICIAL_WEBSITE", "TICKETING", "SEARCH_DISCOVERY"] } } }), db.agendaSource.count({ where: { consecutiveFailures: { gte: 3 } } }),
    db.eventCandidate.count(), db.eventCandidate.count({ where: { fullyVerified: true } }), db.eventCandidate.count({ where: { status: "INCOMPLETE" } }), db.eventCandidate.count({ where: { status: "CONFLICTED" } }), db.eventCandidate.count({ where: { status: "DUPLICATE" } }), db.eventCandidate.count({ where: { draftId: { not: null } } }), db.eventCandidate.count({ where: { status: "AUTO_PUBLISHED" } }), db.eventCandidate.count({ where: { status: "ERROR" } }),
  ]);
  const stats = [["Fontes ativas", activeSources], ["Fontes degradadas", degradedSources], ["Candidatos", discovered], ["100% verificados", fullyVerified], ["Incompletos", incomplete], ["Conflitos", conflicts], ["Duplicidades", duplicates], ["Drafts criados", drafts], ["Auto-publicados", autoPublished], ["Erros", errors]];
  return <>
    <PageHeader title="Descoberta e coleta" description="Pipeline controlado de fontes, candidatos, evidências e mídias. Nenhum candidato publica diretamente." />
    <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{stats.map(([label, value]) => <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4" key={String(label)}><div className="text-2xl font-bold text-orange-400">{value}</div><div className="text-sm text-neutral-400">{label}</div></div>)}</div>
    <div className="mb-6 grid gap-3 sm:grid-cols-2"><p className="rounded-xl border border-neutral-800 p-4 text-sm text-neutral-300">Última coleta: {lastRun ? `${lastRun.status} em ${lastRun.createdAt.toLocaleString("pt-BR")}` : "nenhuma"}</p><p className="rounded-xl border border-neutral-800 p-4 text-sm text-neutral-300">Último worker: {lastWorkerRun ? `${lastWorkerRun.status} em ${lastWorkerRun.createdAt.toLocaleString("pt-BR")}` : "nenhum"}</p></div>
    <p className="mb-6 rounded-xl border border-neutral-800 p-4 text-sm text-neutral-400">Descoberta por mecanismo de busca não está configurada nesta instalação. Fontes diretas oficiais continuam disponíveis normalmente.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Link className="rounded-xl border border-neutral-800 bg-neutral-900 p-5 font-medium hover:border-orange-500" href="/admin/coleta/social">Carrosséis sociais</Link>{[["/admin/coleta/fontes", "Fontes e perfis"], ["/admin/coleta/execucoes", "Execuções"], ["/admin/coleta/candidatos", "Candidatos"], ["/admin/coleta/midias", "Mídias candidatas"], ["/admin/coleta/configuracoes", "Configurações"]].map(([href, label]) => <Link className="rounded-xl border border-neutral-800 bg-neutral-900 p-5 font-medium hover:border-orange-500" href={href!} key={href}>{label}</Link>)}</div>
  </>;
}
