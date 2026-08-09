import { formatInTimeZone } from "date-fns-tz";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/admin-ui";
import { EventForm } from "@/components/admin/catalog-forms";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = getPrisma();
  const [event, venues, tags, sourceRows] = await Promise.all([
    db.event.findUnique({
      where: { id },
      include: { tags: true, sources: { where: { isPrimary: true }, take: 1 } },
    }),
    db.venue.findMany({ orderBy: { name: "asc" } }),
    db.tag.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.agendaSource.findMany({
      where: {
        status: "ACTIVE",
        type: { in: ["ADMIN_MANUAL", "VENUE_MANUAL"] },
      },
      include: { venue: true },
      orderBy: { name: "asc" },
    }),
  ]);
  if (!event) notFound();
  const format = (date: Date) =>
    formatInTimeZone(date, event.timezone, "yyyy-MM-dd'T'HH:mm");
  const record = {
    venueId: event.venueId,
    title: event.title,
    slug: event.slug,
    description: event.description,
    startLocal: format(event.startAt),
    lastEntryLocal: event.lastEntryAt ? format(event.lastEntryAt) : "",
    endLocal: event.endAt ? format(event.endAt) : "",
    openBarStartLocal: event.openBarStartAt ? format(event.openBarStartAt) : "",
    openBarEndLocal: event.openBarEndAt ? format(event.openBarEndAt) : "",
    priceMin: event.priceMin?.toString() ?? null,
    priceMax: event.priceMax?.toString() ?? null,
    hasOpenBar: event.hasOpenBar,
    openBarDescription: event.openBarDescription,
    timezone: event.timezone,
    isFree: event.isFree,
    externalUrl: event.externalUrl,
    status: event.status,
    tags: event.tags.map(({ tagId, weight }) => ({ tagId, weight })),
    primarySourceId: event.sources[0]?.agendaSourceId ?? null,
  };
  const sources = sourceRows.map((source) => ({
    id: source.id,
    name: source.name,
    venueName: source.venue?.name ?? null,
  }));
  return (
    <>
      <PageHeader
        title={`Editar ${event.title}`}
        description={`Chave de duplicidade: ${event.deduplicationKey.slice(0, 16)}…`}
      />
      <EventForm
        id={id}
        venues={venues}
        tags={tags}
        sources={sources}
        record={record}
      />
    </>
  );
}
