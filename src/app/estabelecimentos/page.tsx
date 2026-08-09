import type { Metadata } from "next";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { FilterPanel } from "@/components/public/filter-panel";
import { Pagination } from "@/components/public/pagination";
import { PublicShell } from "@/components/public/public-shell";
import { SearchInput } from "@/components/public/search-input";
import { ResultsToolbar } from "@/components/public/results-toolbar";
import { VenueCard } from "@/components/public/venue-card";
import { EmptyState, PageHeader } from "@/components/public/visual-primitives";
import { parsePublicFilters } from "@/features/catalog/public-filters";
import { getPublicFilterOptions, searchPublishedVenues } from "@/features/catalog/public-queries";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const p = await searchParams;
  return { title: "Estabelecimentos em Curitiba | A Boa CWB", description: "Conheça lugares publicados e suas agendas.", alternates: { canonical: "/estabelecimentos" }, ...(Object.keys(p).length ? { robots: { index: false, follow: true } } : {}) };
}

export default async function VenuesPage({ searchParams }: Props) {
  const raw = await searchParams;
  const filters = parsePublicFilters(raw);
  const db = getPrisma();
  const [result, options] = await Promise.all([searchPublishedVenues(db, filters), getPublicFilterOptions(db)]);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) for (const item of Array.isArray(value) ? value : value ? [value] : []) params.append(key, item);
  return (
    <PublicShell>
      <PageHeader eyebrow="Curadoria local" title="Estabelecimentos" description="Bares, pubs, botecos e outros lugares com personalidade em Curitiba." />
      <div className="mt-6 max-w-3xl"><SearchInput action="/estabelecimentos" defaultValue={filters.q} placeholder="Busque um lugar ou bairro" /></div>
      <div className="mt-7 md:grid md:grid-cols-[auto_minmax(0,1fr)] md:items-start md:gap-6">
        <FilterPanel action="/estabelecimentos" filters={filters} options={options} mode="venues" />
        <section>
          <ResultsToolbar action="/estabelecimentos" filters={filters} total={result.total} />
          {result.items.length ? <div className="grid gap-5 lg:grid-cols-2">{result.items.map((venue) => <VenueCard venue={venue} key={venue.id} />)}</div> : <EmptyState icon={MapPin} title="Nenhum lugar por aqui" description="Tente retirar alguns filtros ou explorar todos os estabelecimentos." action={<Link className="primary-action rounded-xl px-5 py-3 font-semibold" href="/estabelecimentos">Limpar filtros</Link>} />}
          <Pagination page={result.page} pageCount={result.pageCount} total={result.total} params={params} />
        </section>
      </div>
    </PublicShell>
  );
}
