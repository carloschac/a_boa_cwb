import Link from "next/link";
import { AdminTable, EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { getPrisma } from "@/lib/db/prisma";
export const dynamic = "force-dynamic";
export default async function CrawlRunsPage() {
  const items = await getPrisma().crawlRun.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return <><PageHeader title="Execuções" description="Histórico técnico das coletas manuais e em lote." />{items.length ? <AdminTable headers={["Data", "Status", "Páginas", "Candidatos", "Drafts", "Ações"]}>{items.map((item) => <tr key={item.id}><td className="px-4 py-3">{item.createdAt.toLocaleString("pt-BR")}</td><td className="px-4 py-3">{item.status}</td><td className="px-4 py-3">{item.pagesFetched}/{item.pagesAttempted}</td><td className="px-4 py-3">{item.candidatesFound}</td><td className="px-4 py-3">{item.draftsCreated}</td><td className="px-4 py-3"><Link className="text-orange-400" href={`/admin/coleta/execucoes/${item.id}`}>Detalhes</Link></td></tr>)}</AdminTable> : <EmptyState>Nenhuma execução registrada.</EmptyState>}</>;
}
