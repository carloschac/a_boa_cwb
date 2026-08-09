import type { Metadata } from "next";
import Link from "next/link";
import { Compass } from "lucide-react";
import { EventCard } from "@/components/public/event-card";
import { FilterPanel } from "@/components/public/filter-panel";
import { Pagination } from "@/components/public/pagination";
import { PublicShell, SectionHeading } from "@/components/public/public-shell";
import { SearchInput } from "@/components/public/search-input";
import { VenueCard } from "@/components/public/venue-card";
import { ResultsToolbar } from "@/components/public/results-toolbar";
import { EmptyState, PageHeader } from "@/components/public/visual-primitives";
import { parsePublicFilters } from "@/features/catalog/public-filters";
import { getPublicFilterOptions, searchPublishedEvents, searchPublishedVenues } from "@/features/catalog/public-queries";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Explorar Curitiba | A Boa CWB", description: "Busque eventos e estabelecimentos em Curitiba.", alternates: { canonical: "/explorar" }, robots: { index: false, follow: true } };
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ExplorePage({ searchParams }: Props) {
  const raw = await searchParams;
  const filters = parsePublicFilters(raw);
  const db = getPrisma();
  const [events, venues, options] = await Promise.all([
    searchPublishedEvents(db, filters),
    searchPublishedVenues(db, { ...filters, page: 1, pageSize: 6 }),
    getPublicFilterOptions(db),
  ]);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) for (const item of Array.isArray(value) ? value : value ? [value] : []) params.append(key, item);
  const hasResults = events.total + venues.total > 0;

  return (
    <PublicShell>
      <PageHeader eyebrow="Sua próxima boa" title="Explorar Curitiba" description="Busque por nome, bairro ou clima e encontre um lugar que combine com agora." />
      <div className="mt-6 max-w-3xl"><SearchInput action="/explorar" defaultValue={filters.q} /></div>
      <div className="mt-7 md:grid md:grid-cols-[auto_minmax(0,1fr)] md:items-start md:gap-6">
        <FilterPanel action="/explorar" filters={filters} options={options} mode="all" />
        <div>
          <ResultsToolbar action="/explorar" filters={filters} total={events.total + venues.total} />
          {!hasResults ? (
            <EmptyState icon={Compass} title="Nenhum rolê encontrado" description="Tente retirar alguns filtros ou buscar por um termo mais amplo." action={<Link className="primary-action rounded-xl px-5 py-3 font-semibold" href="/explorar">Limpar filtros</Link>} />
          ) : (
            <>
              <section>
                <SectionHeading title={`Eventos (${events.total})`} description="O que está acontecendo pela cidade." />
                {events.items.length ? <div className="grid gap-5 lg:grid-cols-2">{events.items.map((event) => <EventCard event={event} key={event.id} />)}</div> : <EmptyState title="Nenhum evento neste recorte" description="Ainda há estabelecimentos que podem combinar com sua busca." />}
                <Pagination page={events.page} pageCount={events.pageCount} total={events.total} params={params} />
              </section>
              <section className="section-shell">
                <SectionHeading title={`Estabelecimentos (${venues.total})`} description="Lugares para conhecer, voltar ou indicar." />
                {venues.items.length ? <div className="grid gap-5 lg:grid-cols-2">{venues.items.map((venue) => <VenueCard venue={venue} key={venue.id} />)}</div> : <EmptyState title="Nenhum estabelecimento neste recorte" />}
              </section>
            </>
          )}
        </div>
      </div>
    </PublicShell>
  );
}
