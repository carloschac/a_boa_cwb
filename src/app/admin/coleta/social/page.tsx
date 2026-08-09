import Link from "next/link";
import { AdminTable, EmptyState, Feedback, PageHeader } from "@/components/admin/admin-ui";
import { getPrisma } from "@/lib/db/prisma";
export const dynamic = "force-dynamic";
export default async function SocialImportsPage({ searchParams }: { searchParams: Promise<{ success?: string }> }) {
  const { success } = await searchParams;
  const items = await getPrisma().socialPostImport.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { venue: true, _count: { select: { slides: true, events: true } } } });
  return <><PageHeader title="Importações sociais" description="Carrosséis enviados manualmente para extração e revisão. Nada é publicado automaticamente." /><Feedback success={success} /><Link className="mb-6 inline-flex rounded-lg bg-orange-500 px-4 py-2 font-medium text-neutral-950 hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300" href="/admin/coleta/social/importar">Importar carrossel</Link>{items.length ? <AdminTable headers={["Post", "Perfil", "Local", "Status", "Slides", "Eventos", "Ação"]}>{items.map((item) => <tr key={item.id}><td className="max-w-xs truncate px-4 py-3">{item.postUrl}</td><td className="px-4 py-3">{item.profileHandle}</td><td className="px-4 py-3">{item.venue?.name ?? "Candidato/sem associação"}</td><td className="px-4 py-3">{item.status}</td><td className="px-4 py-3">{item._count.slides}</td><td className="px-4 py-3">{item._count.events}</td><td className="px-4 py-3"><Link className="text-orange-400" href={`/admin/coleta/social/${item.id}`}>Revisar</Link></td></tr>)}</AdminTable> : <EmptyState>Nenhum carrossel importado.</EmptyState>}</>;
}
