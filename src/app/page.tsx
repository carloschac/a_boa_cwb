import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, Heart, Sparkles, UsersRound } from "lucide-react";
import { EventCard } from "@/components/public/event-card";
import { PublicEmpty, PublicShell, SectionHeading } from "@/components/public/public-shell";
import { SearchInput } from "@/components/public/search-input";
import { VenueCard } from "@/components/public/venue-card";
import { parsePublicFilters } from "@/features/catalog/public-filters";
import { getPublicFilterOptions, searchPublishedEvents, searchPublishedVenues } from "@/features/catalog/public-queries";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "A Boa CWB | Descubra o que fazer em Curitiba",
  description: "Eventos, bares, cultura e lugares selecionados para aproveitar Curitiba.",
  alternates: { canonical: "/" },
};

const shortcuts = [
  ["Hoje", "date=today"], ["Amanhã", "date=tomorrow"], ["Fim de semana", "date=weekend"],
  ["Grátis", "free=true"], ["Bar", "category=bares"], ["Música ao vivo", "tags=musica-ao-vivo"],
  ["Festa", "tags=festa"], ["Cultural", "category=cultura"],
];

export default async function HomePage() {
  const db = getPrisma();
  const [today, upcoming, free, venues, options] = await Promise.all([
    searchPublishedEvents(db, parsePublicFilters({ date: "today", pageSize: "4" })),
    searchPublishedEvents(db, parsePublicFilters({ date: "7days", pageSize: "6" })),
    searchPublishedEvents(db, parsePublicFilters({ free: "true", pageSize: "4" })),
    searchPublishedVenues(db, parsePublicFilters({ pageSize: "3" })),
    getPublicFilterOptions(db),
  ]);
  const benefits = [
    { icon: Compass, title: "Curadoria local", text: "Encontre lugares que combinam com o momento." },
    { icon: Heart, title: "Guarde suas escolhas", text: "Monte uma lista para decidir com calma." },
    { icon: UsersRound, title: "Decida em grupo", text: "Vote, vete e deixe a roleta desempatar." },
  ];

  return (
    <PublicShell>
      <section className="surface-card relative overflow-hidden rounded-[2rem] bg-[radial-gradient(circle_at_top_right,#f9731630,transparent_42%),linear-gradient(145deg,var(--surface),var(--surface-soft))] px-5 py-12 sm:px-10 sm:py-16">
        <div className="relative z-10">
          <p className="eyebrow">Curitiba tem uma boa para você</p>
          <h1 className="mt-4 max-w-3xl text-4xl leading-[1.04] font-black tracking-[-0.045em] sm:text-6xl">Descubra seu próximo rolê.</h1>
          <p className="mt-5 max-w-2xl text-[var(--muted-strong)] sm:text-lg">Lugares com personalidade, agenda confiável e escolhas mais fáceis — sozinho ou com a galera.</p>
          <div className="mt-8 max-w-2xl"><SearchInput action="/explorar" placeholder="Busque eventos, lugares ou bairros" /></div>
          <div className="mt-5 flex flex-wrap gap-2">
            {shortcuts.map(([label, query]) => (
              <Link className="interactive-button rounded-full px-4 py-2 text-sm font-medium" href={`/explorar?${query}`} key={label}>{label}</Link>
            ))}
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link className="primary-action inline-flex min-h-12 items-center gap-2 rounded-xl px-5 font-bold" href="/explorar">Explorar agora <ArrowRight className="size-4" /></Link>
            <Link className="interactive-button inline-flex min-h-12 items-center gap-2 rounded-xl px-5 font-semibold" href="/para-voce"><Sparkles className="size-4" /> Ver recomendações</Link>
          </div>
        </div>
      </section>

      <section className="mt-8 grid gap-3 sm:grid-cols-3" aria-label="O que você pode fazer">
        {benefits.map(({ icon: Icon, title, text }) => (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-4" key={title}>
            <Icon className="size-5 text-[var(--accent)]" aria-hidden="true" />
            <p className="mt-3 font-bold">{title}</p>
            <p className="text-muted mt-1 text-sm leading-relaxed">{text}</p>
          </div>
        ))}
      </section>

      <section className="section-shell">
        <SectionHeading title="Lugares para conhecer" href="/estabelecimentos" description="Uma seleção para começar a explorar Curitiba." />
        <div className="grid gap-5 md:grid-cols-3">{venues.items.map((venue) => <VenueCard venue={venue} key={venue.id} />)}</div>
      </section>
      {today.items.length > 0 && <HomeSection title="Hoje em Curitiba" href="/eventos?date=today" items={today.items} />}
      {upcoming.items.length > 0 && <HomeSection title="Próximos dias" href="/eventos?date=7days" items={upcoming.items} />}
      {free.items.length > 0 && <HomeSection title="Eventos gratuitos" href="/eventos?free=true" items={free.items} />}

      <section className="section-shell">
        <SectionHeading title="Explore por categoria" description="Comece pelo clima que você procura hoje." />
        <div className="flex flex-wrap gap-3">{options.categories.map((category) => <Link className="interactive-button rounded-xl px-5 py-3 font-medium" href={`/explorar?category=${category.slug}`} key={category.slug}>{category.name}</Link>)}</div>
      </section>

      <section className="section-shell relative overflow-hidden rounded-3xl border border-orange-500/30 bg-[var(--accent-soft)] p-7 sm:p-10">
        <UsersRound className="absolute -right-6 -bottom-8 size-36 text-[var(--accent)] opacity-10" aria-hidden="true" />
        <p className="eyebrow">Todo mundo participa</p>
        <h2 className="mt-2 max-w-xl text-2xl font-extrabold sm:text-3xl">Decida o rolê com seus amigos</h2>
        <p className="text-muted mt-3 max-w-xl leading-relaxed">Crie uma sessão, compartilhe o link, reúna votos e use a roleta quando ninguém conseguir escolher.</p>
        <Link className="primary-action mt-6 inline-flex min-h-12 items-center gap-2 rounded-xl px-5 font-bold" href="/grupos/novo">Criar sessão <ArrowRight className="size-4" /></Link>
      </section>
    </PublicShell>
  );
}

function HomeSection({ title, href, items }: { title: string; href: string; items: Awaited<ReturnType<typeof searchPublishedEvents>>["items"] }) {
  return (
    <section className="section-shell">
      <SectionHeading title={title} href={href} />
      {items.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((event) => <EventCard event={event} key={event.id} />)}</div> : <PublicEmpty>Nenhum evento publicado para este período.</PublicEmpty>}
    </section>
  );
}
