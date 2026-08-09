import type { Metadata } from "next";
import Link from "next/link";
import { Ban, CheckCircle2, Dices, PartyPopper, Trophy, UsersRound, Vote } from "lucide-react";
import { notFound } from "next/navigation";
import { ShareActions } from "@/components/groups/share-actions";
import { SessionPoller } from "@/components/groups/session-poller";
import { PublicShell } from "@/components/public/public-shell";
import { PageHeader, StatPill, VenuePlaceholder } from "@/components/public/visual-primitives";
import { joinPublicSession, toggleGroupVeto, toggleGroupVote } from "@/features/groups/actions";
import { resolveParticipant } from "@/features/groups/participant";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const group = await getPrisma().groupSession.findUnique({ where: { publicToken: token }, select: { title: true, status: true } });
  if (!group || group.status === "ARCHIVED") notFound();
  return { title: `${group.title} | A Boa CWB`, robots: { index: false, follow: false } };
}

export default async function PublicSessionPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = getPrisma();
  const group = await db.groupSession.findUnique({ where: { publicToken: token }, include: { options: { where: { active: true }, include: { venue: { include: { neighborhood: true, category: true } }, votes: true, vetoes: true }, orderBy: { createdAt: "asc" } }, spins: { include: { winningOption: { include: { venue: true } } }, orderBy: { createdAt: "desc" }, take: 10 }, selectedOption: { include: { venue: { include: { neighborhood: true } } } } } });
  if (!group || group.status === "ARCHIVED") notFound();
  const participant = await resolveParticipant(group.id);
  if (!participant) return (
    <PublicShell><section className="mx-auto max-w-lg"><div className="surface-card relative overflow-hidden rounded-[2rem] p-7 sm:p-9"><PartyPopper className="absolute -right-8 -top-8 size-40 text-[var(--accent)] opacity-10" /><p className="eyebrow">Você foi convidado</p><h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{group.title}</h1><p className="text-muted mt-3 leading-relaxed">Entre com um nome para participar. Não é necessário cadastro.</p><form action={joinPublicSession.bind(null, token)} className="mt-7 grid gap-4"><label className="grid gap-2"><span className="font-semibold">Seu nome</span><input autoComplete="nickname" className="input-control h-12 rounded-xl px-4" maxLength={40} name="displayName" required /></label><button className="primary-action min-h-12 rounded-xl font-bold">Entrar na sessão</button></form></div></section></PublicShell>
  );
  const voted = new Set(group.options.flatMap((option) => option.votes.filter((vote) => vote.participantId === participant.id).map(() => option.id)));
  const vetoed = new Set(group.options.flatMap((option) => option.vetoes.filter((veto) => veto.participantId === participant.id).map(() => option.id)));
  const latest = group.spins[0];
  const publicUrl = `${(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/s/${token}`;
  return (
    <PublicShell>
      <SessionPoller active={group.status === "OPEN"} />
      <section className="mx-auto max-w-4xl">
        <PageHeader eyebrow={group.status === "OPEN" ? "Sessão aberta" : "Sessão encerrada"} title={group.title} description={`Olá, ${participant.displayName}. ${Math.max(0, group.maxVotesPerParticipant - voted.size)} votos restantes.`} actions={<ShareActions url={publicUrl} />} />
        {group.selectedOption && <div className="mt-7 relative overflow-hidden rounded-3xl border border-emerald-500/35 bg-emerald-500/10 p-6 sm:p-8"><Trophy className="absolute -right-4 -bottom-5 size-32 text-emerald-500 opacity-10" /><p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">O grupo escolheu</p><h2 className="mt-1 text-3xl font-black">{group.selectedOption.venue.name}</h2><p className="mt-3">{group.selectedOption.venue.addressLine} · {group.selectedOption.venue.neighborhood.name}</p><Link className="interactive-button mt-5 inline-flex min-h-11 items-center rounded-xl px-4 font-semibold" href={`/estabelecimentos/${group.selectedOption.venue.slug}`}>Abrir estabelecimento</Link></div>}
        {!group.selectedOption && latest && <div className="mt-7 flex items-center gap-4 rounded-3xl bg-[var(--accent-soft)] p-6"><span className="grid size-14 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-white"><Dices className="size-6" /></span><div><p className="text-sm font-semibold text-[var(--accent)]">Último resultado da roleta</p><h2 className="mt-1 text-2xl font-black">{latest.winningOption.venue.name}</h2></div></div>}
        <div className="mt-8 flex items-end justify-between gap-4"><div><h2 className="text-2xl font-extrabold">Opções</h2><p className="text-muted mt-1 text-sm">Vote nas suas preferidas e use o veto com cuidado.</p></div><StatPill icon={UsersRound}>{group.options.length} lugares</StatPill></div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {group.options.map((option) => {
            const hasVote = voted.has(option.id), hasVeto = vetoed.has(option.id);
            return <article className={`surface-card overflow-hidden rounded-3xl transition ${hasVote ? "border-orange-500 ring-2 ring-orange-500/15" : ""} ${option.vetoes.length ? "border-red-500/40" : ""}`} key={option.id}><VenuePlaceholder compact category={option.venue.category?.name} className="border-b border-[var(--border)]" name={option.venue.name} /><div className="p-5"><div className="flex items-start justify-between gap-3"><div><h3 className="text-xl font-extrabold"><Link className="hover:text-[var(--accent)]" href={`/estabelecimentos/${option.venue.slug}`}>{option.venue.name}</Link></h3><p className="text-muted mt-1 text-sm">{option.venue.neighborhood.name}</p></div>{hasVote && <CheckCircle2 className="size-6 text-[var(--accent)]" aria-label="Votado" />}</div><div className="mt-4 flex flex-wrap gap-2"><StatPill icon={Vote}>{option.votes.length} votos</StatPill><StatPill icon={Ban} tone={option.vetoes.length ? "danger" : "neutral"}>{option.vetoes.length} vetos</StatPill></div>{group.status === "OPEN" && <div className="mt-5 grid grid-cols-2 gap-2"><form action={toggleGroupVote.bind(null, token, option.id)}><button aria-pressed={hasVote} className={`${hasVote ? "primary-action" : "interactive-button"} min-h-11 w-full rounded-xl px-3 font-semibold`}>{hasVote ? "Retirar voto" : "Votar"}</button></form>{group.allowVeto && <form action={toggleGroupVeto.bind(null, token, option.id)}><button aria-pressed={hasVeto} className={`${hasVeto ? "border-red-500 bg-red-500/10" : "interactive-button"} min-h-11 w-full rounded-xl px-3 font-semibold text-red-600 dark:text-red-300`}>{hasVeto ? "Retirar veto" : "Vetar"}</button></form>}</div>}</div></article>;
          })}
        </div>
        {group.spins.length > 0 && <section className="section-shell"><h2 className="flex items-center gap-2 text-xl font-extrabold"><Dices className="size-5 text-[var(--accent)]" /> Histórico da roleta</h2><p className="text-muted mt-1 text-sm">Todas as opções elegíveis têm a mesma chance.</p><div className="mt-4 grid gap-2 sm:grid-cols-2">{group.spins.map((spin) => <p className="surface-card rounded-xl p-3 text-sm" key={spin.id}>{spin.createdAt.toLocaleString("pt-BR")} · <strong>{spin.winningOption.venue.name}</strong></p>)}</div></section>}
      </section>
    </PublicShell>
  );
}
