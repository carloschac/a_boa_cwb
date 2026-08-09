import { AdminTable, EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { updateMediaCandidate } from "@/features/discovery/admin-actions";
import { getPrisma } from "@/lib/db/prisma";
export const dynamic = "force-dynamic";
export default async function MediaCandidatesPage() {
  const items = await getPrisma().mediaCandidate.findMany({ include: { venue: true }, orderBy: { createdAt: "desc" }, take: 100 });
  return <><PageHeader title="Mídias candidatas" description="Capas e logos aguardando validação técnica e confirmação de direitos." />{items.length ? <AdminTable headers={["Tipo", "Local", "URL", "Método", "Confiança", "Direitos", "Ações"]}>{items.map((item) => <tr key={item.id}><td className="px-4 py-3">{item.type}</td><td className="px-4 py-3">{item.venue?.name ?? "—"}</td><td className="max-w-xs truncate px-4 py-3">{item.url}</td><td className="px-4 py-3">{item.discoveryMethod}</td><td className="px-4 py-3">{item.confidence}%</td><td className="px-4 py-3">{item.rightsStatus}</td><td className="px-4 py-3"><div className="flex gap-2">{["APPROVED", "REJECTED"].map((status) => <form action={updateMediaCandidate} key={status}><input type="hidden" name="mediaId" value={item.id} /><input type="hidden" name="status" value={status} /><button className="text-orange-400" type="submit">{status}</button></form>)}</div></td></tr>)}</AdminTable> : <EmptyState>Nenhuma mídia candidata.</EmptyState>}</>;
}
