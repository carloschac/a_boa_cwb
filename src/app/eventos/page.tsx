import type { Metadata } from "next";
import { EventCard } from "@/components/public/event-card";
import { FilterPanel } from "@/components/public/filter-panel";
import { Pagination } from "@/components/public/pagination";
import { PublicEmpty, PublicShell } from "@/components/public/public-shell";
import { SearchInput } from "@/components/public/search-input";
import { ResultsToolbar } from "@/components/public/results-toolbar";
import { parsePublicFilters } from "@/features/catalog/public-filters";
import {
  getPublicFilterOptions,
  searchPublishedEvents,
} from "@/features/catalog/public-queries";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const p = await searchParams;
  const filtered = Object.keys(p).length > 0;
  return {
    title: "Eventos em Curitiba | A Boa CWB",
    description: "Agenda de eventos publicados em Curitiba.",
    alternates: { canonical: "/eventos" },
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}
export default async function EventsPage({ searchParams }: Props) {
  const raw = await searchParams;
  const filters = parsePublicFilters(raw);
  const db = getPrisma();
  const [result, options] = await Promise.all([
    searchPublishedEvents(db, filters),
    getPublicFilterOptions(db),
  ]);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw))
    for (const item of Array.isArray(value) ? value : value ? [value] : [])
      params.append(key, item);
  return (
    <PublicShell>
      <header className="mb-7">
        <p className="text-sm text-orange-400">Agenda curada</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
          Eventos em Curitiba
        </h1>
        <div className="mt-5 max-w-2xl">
          <SearchInput action="/eventos" defaultValue={filters.q} />
        </div>
      </header>
      <div className="md:grid md:grid-cols-[auto_minmax(0,1fr)] md:items-start md:gap-6">
        <FilterPanel action="/eventos" filters={filters} options={options} />
        <section>
          <ResultsToolbar
            action="/eventos"
            filters={filters}
            total={result.total}
          />
          {result.items.length ? (
            <div className="grid gap-5 lg:grid-cols-2">
              {result.items.map((event) => (
                <EventCard event={event} key={event.id} />
              ))}
            </div>
          ) : (
            <PublicEmpty>Nenhum evento corresponde aos filtros.</PublicEmpty>
          )}
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            params={params}
          />
        </section>
      </div>
    </PublicShell>
  );
}
