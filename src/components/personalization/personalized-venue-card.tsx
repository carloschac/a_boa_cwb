import Link from "next/link";
import { ArrowUpRight, Check, MapPin, UsersRound } from "lucide-react";
import { FavoriteButton } from "./favorite-button";
import { ScoreRing, StatPill, VenuePlaceholder } from "@/components/public/visual-primitives";

export function PersonalizedVenueCard({ venue, score, reasons, favorite, returnTo }: {
  venue: { id: string; slug: string; name: string; priceLevel: number | null; neighborhood: { name: string }; category: { name: string } | null; brand?: { name: string } | null };
  score?: number;
  reasons?: string[];
  favorite: boolean;
  returnTo: string;
}) {
  return (
    <article className="surface-card overflow-hidden rounded-3xl">
      <VenuePlaceholder compact category={venue.category?.name} className="border-b border-[var(--border)]" name={venue.name} />
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">{venue.category?.name ?? venue.brand?.name ?? "Curadoria"}</p>
            <h2 className="mt-2 text-xl font-extrabold tracking-tight"><Link className="inline-flex items-center gap-1.5 hover:text-[var(--accent)]" href={`/estabelecimentos/${venue.slug}`}>{venue.name}<ArrowUpRight className="size-4" /></Link></h2>
          </div>
          {score !== undefined && <ScoreRing score={score} />}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <StatPill icon={MapPin}>{venue.neighborhood.name}</StatPill>
          <StatPill>{venue.priceLevel ? "$".repeat(venue.priceLevel) : "Preço a confirmar"}</StatPill>
        </div>
        {reasons?.length ? <div className="mt-5 rounded-2xl bg-[var(--surface-soft)] p-4"><p className="text-xs font-bold tracking-wide text-[var(--muted)] uppercase">Por que combina</p><ul className="mt-3 space-y-2 text-sm">{reasons.map((reason) => <li className="flex items-start gap-2" key={reason}><Check className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" />{reason}</li>)}</ul></div> : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <FavoriteButton venueId={venue.id} active={favorite} returnTo={returnTo} />
          <Link className="interactive-button inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold" href={`/grupos/novo?venue=${venue.id}`}><UsersRound className="size-4" /> Criar sessão</Link>
        </div>
      </div>
    </article>
  );
}
