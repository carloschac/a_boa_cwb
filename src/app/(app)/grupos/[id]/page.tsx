import Link from "next/link";
import { Ban, CheckCircle2, Dices, ExternalLink, Settings2, Trophy, UsersRound, Vote } from "lucide-react";
import { notFound } from "next/navigation";
import { ShareActions } from "@/components/groups/share-actions";
import { PageHeader, StatPill, VenuePlaceholder } from "@/components/public/visual-primitives";
import { acceptRouletteResult, addGroupOption, removeGroupOption, setGroupStatus, spinRoulette, updateGroupSettings } from "@/features/groups/actions";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";

export default async function GroupDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const db = getPrisma();
  const group = await db.groupSession.findFirst({ where: { id, hostUserId: user.id }, include: { participants: { orderBy: { createdAt: "asc" } }, options: { include: { venue: { include: { neighborhood: true, category: true } }, votes: true, vetoes: true }, orderBy: { createdAt: "asc" } }, spins: { include: { winningOption: { include: { venue: true } } }, orderBy: { createdAt: "desc" } }, selectedOption: { include: { venue: true } } } });
  if (!group) notFound();
  const available = await db.venue.findMany({ where: { status: "PUBLISHED", groupOptions: { none: { sessionId: id } } }, orderBy: { name: "asc" } });
  const publicUrl = `${(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/s/${group.publicToken}`;
  const latest = group.spins[0];
  return (
    <section>
      <PageHeader eyebrow={group.status === "OPEN" ? "Sessão aberta" : "Sessão encerrada"} title={group.title} description={`${group.participants.length} participantes · ${group.options.filter((option) => option.active).length} opções`} actions={<ShareActions url={publicUrl} />} />
      {group.selectedOption && <div className="mt-7 flex items-start gap-4 rounded-3xl border border-emerald-500/35 bg-emerald-500/10 p-6"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-500/15"><Trophy className="size-6 text-emerald-600 dark:text-emerald-300" /></span><div><p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">Resultado aceito</p><h2 className="mt-1 text-2xl font-black">{group.selectedOption.venue.name}</h2></div></div>}
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)]">
        <div>
          <div className="flex items-center justify-between"><h2 className="text-2xl font-extrabold">Opções</h2><StatPill icon={Vote}>{group.options.reduce((sum, option) => sum + option.votes.length, 0)} votos</StatPill></div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {group.options.filter((option) => option.active).map((option) => <article className={`surface-card overflow-hidden rounded-2xl ${option.vetoes.length ? "border-red-500/40" : ""}`} key={option.id}><VenuePlaceholder compact category={option.venue.category?.name} className="border-b border-[var(--border)]" name={option.venue.name} /><div className="p-4"><h3 className="font-extrabold">{option.venue.name}</h3><p className="text-muted mt-1 text-sm">{option.venue.neighborhood.name}</p><div className="mt-3 flex flex-wrap gap-2"><StatPill icon={Vote}>{option.votes.length} votos</StatPill><StatPill icon={Ban} tone={option.vetoes.length ? "danger" : "neutral"}>{option.vetoes.length} vetos</StatPill></div>{group.status === "OPEN" && <form action={removeGroupOption.bind(null, id, option.id)}><button className="mt-4 min-h-10 rounded-lg px-2 text-sm font-medium text-red-600 hover:bg-red-500/10 dark:text-red-300">Remover</button></form>}</div></article>)}
          </div>
          {group.status === "OPEN" && available.length > 0 && <form action={async (formData) => { "use server"; await addGroupOption(id, String(formData.get("venueId"))); }} className="surface-card mt-4 flex flex-col gap-2 rounded-2xl p-3 sm:flex-row"><select className="input-control min-h-11 flex-1 rounded-xl px-3" name="venueId">{available.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}</select><button className="interactive-button rounded-xl px-4 font-semibold">Adicionar opção</button></form>}
        </div>
        <aside className="space-y-5">
          <div className="surface-card rounded-2xl p-5"><h2 className="flex items-center gap-2 font-bold"><UsersRound className="size-5 text-[var(--accent)]" /> Participantes</h2><ul className="mt-4 space-y-2 text-sm">{group.participants.map((participant) => <li className="flex items-center justify-between rounded-lg bg-[var(--surface-soft)] px-3 py-2" key={participant.id}>{participant.displayName}{participant.isHost && <span className="text-xs text-[var(--accent)]">Anfitrião</span>}</li>)}</ul></div>
          {group.status === "OPEN" && <form action={updateGroupSettings.bind(null, id)} className="surface-card grid gap-3 rounded-2xl p-5"><h2 className="flex items-center gap-2 font-bold"><Settings2 className="size-5 text-[var(--accent)]" /> Configurações</h2><input className="input-control h-11 rounded-lg px-3" defaultValue={group.title} name="title" required /><label className="flex min-h-10 items-center gap-2"><input className="size-4" defaultChecked={group.allowGuestVoting} name="allowGuestVoting" type="checkbox" /> Voto de convidados</label><label className="flex min-h-10 items-center gap-2"><input className="size-4" defaultChecked={group.allowVeto} name="allowVeto" type="checkbox" /> Veto</label><label className="grid gap-1 text-sm">Limite de votos<input className="input-control h-10 rounded-lg px-3" defaultValue={group.maxVotesPerParticipant} max={20} min={1} name="maxVotesPerParticipant" type="number" /></label><button className="interactive-button min-h-11 rounded-xl font-semibold">Salvar</button></form>}
        </aside>
      </div>

      <section className="section-shell surface-card relative overflow-hidden rounded-[2rem] p-6 sm:p-8">
        <Dices className="absolute -right-8 -top-8 size-44 text-[var(--accent)] opacity-[0.06]" />
        <div className="relative"><p className="eyebrow">Hora de decidir</p><h2 className="mt-2 text-2xl font-black sm:text-3xl">Roleta</h2><p className="text-muted mt-2 max-w-2xl text-sm leading-relaxed">Todas as opções elegíveis têm a mesma chance. Votos não alteram a probabilidade e opções vetadas ficam fora quando o veto está habilitado.</p>
        {latest && <div className="mt-6 flex items-center gap-4 rounded-2xl border border-orange-500/25 bg-[var(--accent-soft)] p-5"><span className="grid size-12 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-white"><Trophy className="size-5" /></span><div><p className="text-sm font-semibold text-[var(--accent)]">Último giro</p><strong className="text-xl">{latest.winningOption.venue.name}</strong><p className="text-muted text-xs">{latest.createdAt.toLocaleString("pt-BR")}</p></div></div>}
        <div className="mt-5 flex flex-wrap gap-2">{group.status === "OPEN" && <form action={spinRoulette.bind(null, id)}><button className="primary-action inline-flex min-h-12 items-center gap-2 rounded-xl px-5 font-bold"><Dices className="size-5" /> Girar roleta</button></form>}{group.status === "OPEN" && latest && <form action={acceptRouletteResult.bind(null, id, latest.id)}><button className="interactive-button inline-flex min-h-12 items-center gap-2 rounded-xl px-5 font-semibold"><CheckCircle2 className="size-5" /> Aceitar resultado e encerrar</button></form>}{group.status === "OPEN" && <form action={setGroupStatus.bind(null, id, "CLOSED")}><button className="interactive-button min-h-12 rounded-xl px-5 font-semibold">Encerrar sem resultado</button></form>}<form action={setGroupStatus.bind(null, id, "ARCHIVED")}><button className="min-h-12 rounded-xl px-4 text-sm font-medium text-red-600 hover:bg-red-500/10 dark:text-red-300">Arquivar</button></form></div>
        {group.spins.length > 1 && <div className="mt-6 border-t border-[var(--border)] pt-5"><h3 className="font-bold">Histórico</h3><div className="mt-3 grid gap-2 sm:grid-cols-2">{group.spins.map((spin) => <p className="rounded-xl bg-[var(--surface-soft)] p-3 text-sm" key={spin.id}>{spin.createdAt.toLocaleString("pt-BR")} · {spin.winningOption.venue.name}</p>)}</div></div>}</div>
      </section>
      <Link className="interactive-button mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold" href={publicUrl}>Abrir página pública <ExternalLink className="size-4" /></Link>
    </section>
  );
}
