import Link from "next/link";
import { ArrowUpRight, CalendarDays, MapPin, Ticket } from "lucide-react";
import { formatEventDate, formatPrice } from "@/features/catalog/formatters";
import { DateBadge } from "./metadata";
import { TagChip } from "./chips";
import { EventStatusBadges } from "./event-status-badges";
import { VenuePlaceholder } from "./visual-primitives";

export interface EventCardData {
  slug: string;
  title: string;
  startAt: Date;
  endAt: Date | null;
  lastEntryAt: Date | null;
  status: string;
  hasOpenBar: boolean;
  timezone: string;
  isFree: boolean;
  priceMin: { toNumber(): number } | number | null;
  venue: {
    name: string;
    neighborhood: { name: string };
    category?: { name: string } | null;
  };
  tags: Array<{ tag: { name: string } }>;
}

export function EventCard({ event }: { event: EventCardData }) {
  return (
    <article className="surface-card interactive-card group overflow-hidden rounded-3xl">
      <div className="relative">
        <VenuePlaceholder
          category={event.venue.category?.name ?? "Evento"}
          className="border-b border-[var(--border)]"
          name={event.venue.name}
        />
        <DateBadge date={event.startAt} timezone={event.timezone} />
      </div>
      <div className="p-5 sm:p-6">
        <EventStatusBadges event={event} />
        <p className="eyebrow mt-3">
          {event.venue.category?.name ?? "Evento"}
        </p>
        <div className="flex items-start justify-between gap-4">
          <h3 className="mt-2 text-xl leading-tight font-extrabold tracking-tight">
            <Link
              className="after:absolute after:inset-0 after:content-[''] hover:text-[var(--accent)] focus-visible:outline-none"
              href={`/eventos/${event.slug}`}
            >
              {event.title}
            </Link>
          </h3>
          <ArrowUpRight
            aria-hidden="true"
            className="mt-2 size-5 shrink-0 text-[var(--muted)] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
          />
        </div>
        <p className="mt-4 flex items-center gap-2 text-sm text-[var(--muted-strong)]">
          <CalendarDays className="size-4 text-[var(--accent)]" aria-hidden="true" />
          {formatEventDate(event.startAt, event.timezone)}
        </p>
        <p className="text-muted mt-2 flex items-center gap-2 text-sm">
          <MapPin className="size-4" aria-hidden="true" />
          {event.venue.name} · {event.venue.neighborhood.name}
        </p>
        <p className="mt-3 flex items-center gap-2 font-semibold">
          <Ticket className="size-4 text-[var(--accent)]" aria-hidden="true" />
          {formatPrice(event)}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {event.tags.slice(0, 3).map(({ tag }) => (
            <TagChip key={tag.name} label={tag.name} />
          ))}
        </div>
      </div>
    </article>
  );
}
