import Link from "next/link";
import { ArrowRight, Plus, UsersRound } from "lucide-react";
import { EmptyState, PageHeader, StatPill } from "@/components/public/visual-primitives";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";

export default async function GroupsPage() {
  const user = await requireUser();
  const groups = await getPrisma().groupSession.findMany({ where: { hostUserId: user.id, status: { not: "ARCHIVED" } }, include: { _count: { select: { participants: true, options: true } }, selectedOption: { include: { venue: true } } }, orderBy: { updatedAt: "desc" } });
  return (
    <section>
      <PageHeader eyebrow="Decisão em grupo" title="Suas sessões" description="Reúna opções, compartilhe com a galera e chegue a uma escolha sem estresse." actions={<Link className="primary-action inline-flex min-h-12 items-center gap-2 rounded-xl px-5 font-bold" href="/grupos/novo"><Plus className="size-4" /> Nova sessão</Link>} />
      {groups.length ? <div className="mt-8 grid gap-5 sm:grid-cols-2">{groups.map((group) => <Link className="surface-card interactive-card group rounded-3xl p-6" href={`/grupos/${group.id}`} key={group.id}><div className="flex items-start justify-between gap-3"><div><span className="eyebrow">{group.status === "OPEN" ? "Em andamento" : "Encerrada"}</span><h2 className="mt-2 text-xl font-extrabold tracking-tight">{group.title}</h2></div><ArrowRight className="size-5 text-[var(--muted)] transition group-hover:translate-x-1 group-hover:text-[var(--accent)]" /></div><div className="mt-5 flex flex-wrap gap-2"><StatPill icon={UsersRound}>{group._count.participants} participantes</StatPill><StatPill>{group._count.options} opções</StatPill></div>{group.selectedOption && <p className="mt-5 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300">Escolhido: {group.selectedOption.venue.name}</p>}</Link>)}</div> : <EmptyState className="mt-8" icon={UsersRound} title="A próxima escolha pode ser coletiva" description="Crie uma sessão, adicione lugares e compartilhe com os amigos." action={<Link className="primary-action inline-flex items-center gap-2 rounded-xl px-5 py-3 font-semibold" href="/grupos/novo"><Plus className="size-4" /> Criar primeira sessão</Link>} />}
    </section>
  );
}
