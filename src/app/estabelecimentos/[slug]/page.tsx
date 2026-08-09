import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ExternalLink, MapPin, UsersRound, WalletCards } from "lucide-react";
import { notFound } from "next/navigation";
import { EventCard } from "@/components/public/event-card";
import { TagChip } from "@/components/public/chips";
import { PublicEmpty, PublicShell, SectionHeading } from "@/components/public/public-shell";
import { StatPill, VenuePlaceholder } from "@/components/public/visual-primitives";
import { formatPriceLevel } from "@/features/catalog/formatters";
import { findPublishedVenue } from "@/features/catalog/public-queries";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const venue = await findPublishedVenue(getPrisma(), slug);
  return venue ? { title: `${venue.name} | A Boa CWB`, description: venue.description ?? `Agenda de ${venue.name}.`, alternates: { canonical: `/estabelecimentos/${slug}` }, openGraph: { title: venue.name, description: venue.description ?? `Agenda de ${venue.name}.`, type: "website" } } : { title: "Estabelecimento não encontrado" };
}

export default async function VenuePage({ params }: Props) {
  const { slug } = await params;
  const venue = await findPublishedVenue(getPrisma(), slug);
  if (!venue) notFound();
  const source = venue.agendaSources[0];
  return (
    <PublicShell>
      <article>
        <Link className="interactive-button mb-5 inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-medium" href="/estabelecimentos"><ArrowLeft className="size-4" /> Voltar aos lugares</Link>
        <header className="surface-card relative overflow-hidden rounded-[2rem]">
          <VenuePlaceholder category={venue.category?.name} className="min-h-64 sm:min-h-80" name={venue.name} />
          <div className="relative border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_94%,transparent)] p-6 sm:p-9">
            <p className="eyebrow">{venue.category?.name ?? "Estabelecimento"}</p>
            {venue.brand && <p className="text-muted mt-2 text-sm">Uma unidade de {venue.brand.name}</p>}
            <h1 className="mt-2 max-w-4xl text-3xl leading-tight font-black tracking-tight sm:text-5xl">{venue.name}</h1>
            <div className="mt-5 flex flex-wrap gap-2">
              <StatPill icon={MapPin}>{venue.neighborhood.name}</StatPill>
              <StatPill icon={WalletCards}>{formatPriceLevel(venue.priceLevel)}</StatPill>
            </div>
            <p className="text-muted mt-4 text-sm">{venue.addressLine}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {venue.externalUrl && <Link className="primary-action inline-flex min-h-12 items-center gap-2 rounded-xl px-5 font-bold" href={`/sair/venue/${venue.id}`}>Abrir site oficial <ExternalLink className="size-4" /></Link>}
              <Link className="interactive-button inline-flex min-h-12 items-center gap-2 rounded-xl px-5 font-semibold" href={`/grupos/novo?venue=${venue.id}`}><UsersRound className="size-4" /> Usar em uma sessão</Link>
            </div>
          </div>
        </header>

        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
          <section>
            <h2 className="text-2xl font-extrabold tracking-tight">Sobre o lugar</h2>
            <p className="text-muted mt-4 max-w-3xl text-base leading-8">{venue.description ?? "Este estabelecimento ainda não adicionou uma descrição."}</p>
            <div className="mt-6 flex flex-wrap gap-2">{venue.tags.map(({ tag }) => <TagChip label={tag.name} key={tag.id} />)}</div>
          </section>
          <aside className="surface-card h-fit rounded-2xl p-5">
            <p className="text-sm font-bold">Informação da agenda</p>
            {source ? <><p className="text-muted mt-2 text-sm leading-relaxed">Fonte: {source.name}</p><p className="text-muted mt-1 text-sm">Última verificação: {source.lastVerifiedAt ? source.lastVerifiedAt.toLocaleDateString("pt-BR") : "não informada"}</p></> : <p className="text-muted mt-2 text-sm">Fonte ainda não informada.</p>}
          </aside>
        </div>

        <section className="section-shell">
          <SectionHeading title="Próximos eventos" description={`O que vem por aí no ${venue.name}.`} />
          {venue.events.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{venue.events.map((event) => <EventCard event={event} key={event.id} />)}</div> : <PublicEmpty title="Agenda tranquila por enquanto">Nenhum evento futuro publicado. Você ainda pode conhecer o lugar.</PublicEmpty>}
        </section>
      </article>
    </PublicShell>
  );
}
