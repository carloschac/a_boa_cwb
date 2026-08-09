import Link from "next/link";
import { AdminTable, EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { getPrisma } from "@/lib/db/prisma";
export const dynamic = "force-dynamic";
export default async function CandidatesPage() {
  const items = await getPrisma().eventCandidate.findMany({ include: { venue: true }, orderBy: { createdAt: "desc" }, take: 100 });
  return <><PageHeader title="Candidatos" description="Área técnica anterior ao rascunho editorial." />{items.length ? <AdminTable headers={["Evento", "Local", "Confiança", "2ª coleta", "Status", "Ações"]}>{items.map((item) => <tr key={item.id}><td className="px-4 py-3">{item.title ?? "Sem título"}</td><td className="px-4 py-3">{item.venue?.name ?? "Não associado"}</td><td className="px-4 py-3">{item.overallConfidence}%</td><td className="px-4 py-3">{item.secondCheckStatus}</td><td className="px-4 py-3">{item.status}</td><td className="px-4 py-3"><Link className="text-orange-400" href={`/admin/coleta/candidatos/${item.id}`}>Revisar</Link></td></tr>)}</AdminTable> : <EmptyState>Nenhum candidato coletado.</EmptyState>}</>;
}
