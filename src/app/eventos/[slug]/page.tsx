import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TagChip } from "@/components/public/chips";
import { PriceLabel } from "@/components/public/metadata";
import { PublicShell } from "@/components/public/public-shell";
import { EventStatusBadges } from "@/components/public/event-status-badges";
import { formatEventDate } from "@/features/catalog/formatters";
import {
  findPublicEvent,
  isPublicEventAvailable,
} from "@/features/catalog/public-queries";
import { getPrisma } from "@/lib/db/prisma";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const event = await findPublicEvent(getPrisma(), slug);
  return event
    ? {
        title: `${event.title} | A Boa CWB`,
        description:
          event.description ?? `${event.title} em ${event.venue.name}.`,
        alternates: { canonical: `/eventos/${slug}` },
        openGraph: {
          title: event.title,
          description:
            event.description ?? `${event.title} em ${event.venue.name}.`,
          type: "article",
        },
      }
    : { title: "Evento não encontrado" };
}
export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  const event = await findPublicEvent(getPrisma(), slug);
  if (!event) notFound();
  const available = isPublicEventAvailable(event);
  const source = event.sources[0];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    startDate: event.startAt.toISOString(),
    ...(event.endAt ? { endDate: event.endAt.toISOString() } : {}),
    eventStatus:
      event.status === "CANCELLED"
        ? "https://schema.org/EventCancelled"
        : "https://schema.org/EventScheduled",
    location: {
      "@type": "Place",
      name: event.venue.name,
      address: event.venue.addressLine,
    },
    ...(event.externalUrl ? { url: event.externalUrl } : {}),
  };
  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <article className="max-w-4xl">
        <div className="h-48 rounded-3xl bg-[radial-gradient(circle_at_top_right,#f9731640,transparent_40%),linear-gradient(145deg,var(--surface-raised),var(--surface-soft))]" />
        {!available && (
          <div className="mt-5 rounded-xl border border-amber-800 bg-amber-950/30 p-4 text-amber-200">
            Este evento não está mais disponível.
          </div>
        )}
        <p className="mt-7 text-sm font-medium text-orange-400">
          {formatEventDate(event.startAt, event.timezone)}
        </p>
        <div className="mt-3">
          <EventStatusBadges event={event} />
        </div>
        <h1 className="mt-2 text-3xl font-bold sm:text-5xl">{event.title}</h1>
        <p className="mt-4 text-[var(--muted-strong)]">
          <Link
            className="font-semibold text-orange-400"
            href={`/estabelecimentos/${event.venue.slug}`}
          >
            {event.venue.name}
          </Link>{" "}
          · {event.venue.addressLine} · {event.venue.neighborhood.name}
        </p>
        {event.description && (
          <p className="mt-6 text-lg">{event.description}</p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          {event.tags.map(({ tag }) => (
            <TagChip label={tag.name} key={tag.id} />
          ))}
        </div>
        <dl className="surface-card mt-8 grid gap-4 rounded-2xl p-5 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-neutral-500">Abertura</dt>
            <dd>{formatEventDate(event.startAt, event.timezone)}</dd>
          </div>
          {event.lastEntryAt && (
            <div>
              <dt className="text-sm text-neutral-500">Limite de entrada</dt>
              <dd>{formatEventDate(event.lastEntryAt, event.timezone)}</dd>
            </div>
          )}
          {event.endAt && (
            <div>
              <dt className="text-sm text-neutral-500">Encerramento</dt>
              <dd>{formatEventDate(event.endAt, event.timezone)}</dd>
            </div>
          )}
          <div>
            <dt className="text-sm text-neutral-500">Preço</dt>
            <dd>
              <PriceLabel isFree={event.isFree} priceMin={event.priceMin} />
            </dd>
          </div>
          {event.hasOpenBar && (
            <div className="sm:col-span-2">
              <dt className="text-sm text-neutral-500">Open bar</dt>
              <dd>
                {event.openBarDescription ?? "Disponível neste evento"}
                {(event.openBarStartAt || event.openBarEndAt) && (
                  <span className="mt-1 block text-sm text-[var(--muted-strong)]">
                    {event.openBarStartAt
                      ? formatEventDate(event.openBarStartAt, event.timezone)
                      : "Início não informado"}
                    {" — "}
                    {event.openBarEndAt
                      ? formatEventDate(event.openBarEndAt, event.timezone)
                      : "fim não informado"}
                  </span>
                )}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-sm text-neutral-500">Fuso horário</dt>
            <dd>{event.timezone}</dd>
          </div>
          {source && (
            <>
              <div>
                <dt className="text-sm text-neutral-500">Fonte</dt>
                <dd>{source.agendaSource.name}</dd>
              </div>
              <div>
                <dt className="text-sm text-neutral-500">Última verificação</dt>
                <dd>
                  {source.lastVerifiedAt?.toLocaleString("pt-BR") ??
                    "Não informada"}
                </dd>
              </div>
            </>
          )}
        </dl>
        {available && event.externalUrl && (
          <Link
            className="primary-action mt-8 inline-flex rounded-lg px-5 py-3 font-semibold"
            href={`/sair/event/${event.id}`}
          >
            Abrir link oficial
          </Link>
        )}
      </article>
    </PublicShell>
  );
}
