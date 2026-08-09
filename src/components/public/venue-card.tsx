import Link from "next/link";
import { ArrowUpRight, CalendarDays, MapPin, WalletCards } from "lucide-react";
import { formatEventDate, formatPriceLevel } from "@/features/catalog/formatters";
import { TagChip } from "./chips";
import { StatPill, VenuePlaceholder } from "./visual-primitives";

export interface VenueCardData {
  slug: string;
  name: string;
  description?: string | null;
  priceLevel: number | null;
  neighborhood: { name: string };
  category: { name: string } | null;
  brand: { name: string } | null;
  tags: Array<{ tag: { name: string } }>;
  events: Array<{ title: string; startAt: Date; timezone: string }>;
}

export function VenueCard({ venue }: { venue: VenueCardData }) {
  const nextEvent = venue.events[0];
  return (
    <article className="surface-card interactive-card group overflow-hidden rounded-3xl">
      <VenuePlaceholder
        category={venue.category?.name}
        className="border-b border-[var(--border)]"
        name={venue.name}
      />
      <div className="flex min-h-64 flex-col p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">
              {venue.brand?.name ?? venue.category?.name ?? "Estabelecimento"}
            </p>
            <h3 className="mt-2 text-xl leading-tight font-extrabold tracking-tight">
              <Link
                className="after:absolute after:inset-0 after:content-[''] hover:text-[var(--accent)] focus-visible:outline-none"
                href={`/estabelecimentos/${venue.slug}`}
              >
                {venue.name}
              </Link>
            </h3>
          </div>
          <ArrowUpRight
            aria-hidden="true"
            className="size-5 shrink-0 text-[var(--muted)] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <StatPill icon={MapPin}>{venue.neighborhood.name}</StatPill>
          <StatPill icon={WalletCards}>
            {formatPriceLevel(venue.priceLevel)}
          </StatPill>
        </div>
        {venue.description && (
          <p className="text-muted mt-4 line-clamp-2 text-sm leading-relaxed">
            {venue.description}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {venue.tags.slice(0, 3).map(({ tag }) => (
            <TagChip key={tag.name} label={tag.name} />
          ))}
        </div>
        <div className="mt-auto pt-5">
          {nextEvent ? (
            <p className="flex items-start gap-2 border-t border-[var(--border)] pt-4 text-sm text-[var(--muted-strong)]">
              <CalendarDays
                className="mt-0.5 size-4 shrink-0 text-[var(--accent)]"
                aria-hidden="true"
              />
              <span>
                <strong>Próximo:</strong> {nextEvent.title}
                <br />
                <span className="text-muted">
                  {formatEventDate(nextEvent.startAt, nextEvent.timezone)}
                </span>
              </span>
            </p>
          ) : (
            <p className="text-muted border-t border-[var(--border)] pt-4 text-xs">
              Veja detalhes e informações do local
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
