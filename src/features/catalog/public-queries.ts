import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";
import { getDateRange, type PublicFilters } from "./public-filters";

type PublicClient = Pick<
  PrismaClient,
  "venue" | "event" | "neighborhood" | "category" | "tag" | "$transaction"
>;

export function publicEventWhere(now = new Date()): Prisma.EventWhereInput {
  const relevanceThreshold = new Date(now.getTime() - 6 * 60 * 60 * 1000);
  return {
    status: "PUBLISHED",
    venue: { status: "PUBLISHED" },
    OR: [
      { endAt: { gte: now } },
      { endAt: null, startAt: { gte: relevanceThreshold } },
    ],
  };
}

function eventSearch(q: string): Prisma.EventWhereInput | undefined {
  if (!q) return undefined;
  const normalized = normalizeEventTitle(q);
  return {
    OR: [
      { title: { contains: q, mode: "insensitive" } },
      { normalizedTitle: { contains: normalized, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { venue: { name: { contains: q, mode: "insensitive" } } },
      { venue: { description: { contains: q, mode: "insensitive" } } },
      { venue: { brand: { name: { contains: q, mode: "insensitive" } } } },
      {
        venue: { neighborhood: { name: { contains: q, mode: "insensitive" } } },
      },
      { venue: { category: { name: { contains: q, mode: "insensitive" } } } },
      {
        tags: { some: { tag: { name: { contains: q, mode: "insensitive" } } } },
      },
    ],
  };
}

export function buildEventWhere(
  filters: PublicFilters,
  now = new Date(),
): Prisma.EventWhereInput {
  const base = publicEventWhere(now);
  const range = getDateRange(filters.date, filters.customDate, now);
  const and: Prisma.EventWhereInput[] = [base];
  const search = eventSearch(filters.q);
  if (search) and.push(search);
  if (range)
    and.push({
      startAt: { lt: range.end },
      OR: [
        { endAt: { gte: range.start } },
        { endAt: null, startAt: { gte: range.start } },
      ],
    });
  if (filters.neighborhood)
    and.push({ venue: { neighborhood: { slug: filters.neighborhood } } });
  if (filters.category)
    and.push({ venue: { category: { slug: filters.category } } });
  if (filters.venue) and.push({ venue: { slug: filters.venue } });
  if (filters.tags.length)
    and.push({ tags: { some: { tag: { slug: { in: filters.tags } } } } });
  if (filters.free) and.push({ isFree: true });
  if (filters.price === "under-25")
    and.push({ OR: [{ isFree: true }, { priceMin: { lte: 25 } }] });
  if (filters.price === "25-50") and.push({ priceMin: { gte: 25, lte: 50 } });
  if (filters.price === "over-50") and.push({ priceMin: { gt: 50 } });
  return { AND: and };
}

export function eventOrderBy(
  sort: PublicFilters["sort"],
): Prisma.EventOrderByWithRelationInput[] {
  if (sort === "recent") return [{ createdAt: "desc" }, { startAt: "asc" }];
  if (sort === "price")
    return [
      { isFree: "desc" },
      { priceMin: { sort: "asc", nulls: "last" } },
      { startAt: "asc" },
    ];
  if (sort === "alpha") return [{ title: "asc" }];
  return [{ startAt: "asc" }];
}

const eventInclude = {
  venue: { include: { neighborhood: true, category: true } },
  tags: { include: { tag: true }, orderBy: { weight: "desc" as const } },
  sources: {
    where: { isPrimary: true },
    include: {
      // Keep public catalog queries compatible while discovery migrations are
      // intentionally pending in the main database. Selecting the relation
      // wholesale would request the 0011-only discovery columns.
      agendaSource: {
        select: {
          id: true,
          name: true,
          type: true,
          sourceUrl: true,
          lastVerifiedAt: true,
        },
      },
    },
    take: 1,
  },
} satisfies Prisma.EventInclude;

export async function searchPublishedEvents(
  client: PublicClient,
  filters: PublicFilters,
  now = new Date(),
) {
  const where = buildEventWhere(filters, now);
  const [items, total] = await Promise.all([
    client.event.findMany({
      where,
      include: eventInclude,
      orderBy: eventOrderBy(filters.sort),
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    client.event.count({ where }),
  ]);
  return {
    items,
    total,
    page: filters.page,
    pageSize: filters.pageSize,
    pageCount: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

export function buildVenueWhere(
  filters: PublicFilters,
): Prisma.VenueWhereInput {
  const and: Prisma.VenueWhereInput[] = [{ status: "PUBLISHED" }];
  if (filters.q)
    and.push({
      OR: [
        { name: { contains: filters.q, mode: "insensitive" } },
        { description: { contains: filters.q, mode: "insensitive" } },
        { branchName: { contains: filters.q, mode: "insensitive" } },
        { brand: { name: { contains: filters.q, mode: "insensitive" } } },
        {
          neighborhood: { name: { contains: filters.q, mode: "insensitive" } },
        },
        { category: { name: { contains: filters.q, mode: "insensitive" } } },
        {
          tags: {
            some: {
              tag: { name: { contains: filters.q, mode: "insensitive" } },
            },
          },
        },
      ],
    });
  if (filters.neighborhood)
    and.push({ neighborhood: { slug: filters.neighborhood } });
  if (filters.category) and.push({ category: { slug: filters.category } });
  if (filters.tags.length)
    and.push({ tags: { some: { tag: { slug: { in: filters.tags } } } } });
  if (filters.price && /^([1-4])$/.test(filters.price))
    and.push({ priceLevel: Number(filters.price) });
  return { AND: and };
}

export async function searchPublishedVenues(
  client: PublicClient,
  filters: PublicFilters,
  now = new Date(),
) {
  const where = buildVenueWhere(filters);
  const orderBy: Prisma.VenueOrderByWithRelationInput[] =
    filters.sort === "recent"
      ? [{ createdAt: "desc" }]
      : filters.sort === "price"
        ? [{ priceLevel: { sort: "asc", nulls: "last" } }, { name: "asc" }]
        : [{ name: "asc" }];
  const [items, total] = await Promise.all([
    client.venue.findMany({
      where,
      include: {
        city: true,
        neighborhood: true,
        category: true,
        brand: true,
        tags: { include: { tag: true }, orderBy: { weight: "desc" } },
        events: {
          where: publicEventWhere(now),
          orderBy: { startAt: "asc" },
          take: 1,
        },
      },
      orderBy,
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    client.venue.count({ where }),
  ]);
  return {
    items,
    total,
    page: filters.page,
    pageSize: filters.pageSize,
    pageCount: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

export function findPublishedVenue(
  client: PublicClient,
  slug: string,
  now = new Date(),
) {
  return client.venue.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: {
      city: true,
      neighborhood: true,
      category: true,
      brand: true,
      tags: { include: { tag: true }, orderBy: { weight: "desc" } },
      agendaSources: {
        where: { status: "ACTIVE" },
        orderBy: { lastVerifiedAt: "desc" },
        take: 1,
        select: {
          id: true,
          name: true,
          type: true,
          sourceUrl: true,
          lastVerifiedAt: true,
        },
      },
      events: {
        where: publicEventWhere(now),
        orderBy: { startAt: "asc" },
        take: 20,
        include: eventInclude,
      },
    },
  });
}

export function findPublicEvent(client: PublicClient, slug: string) {
  return client.event.findFirst({
    where: {
      slug,
      status: { in: ["PUBLISHED", "CANCELLED", "EXPIRED"] },
      venue: { status: "PUBLISHED" },
    },
    include: {
      ...eventInclude,
      venue: { include: { city: true, neighborhood: true, category: true } },
    },
  });
}

export function isPublicEventAvailable(
  event: { status: string; startAt: Date; endAt: Date | null },
  now = new Date(),
) {
  if (event.status !== "PUBLISHED") return false;
  return event.endAt
    ? event.endAt >= now
    : event.startAt >= new Date(now.getTime() - 6 * 60 * 60 * 1000);
}

export async function getPublicFilterOptions(client: PublicClient) {
  const [neighborhoods, categories, tags, venues] = await Promise.all([
    client.neighborhood.findMany({
      where: { active: true, venues: { some: { status: "PUBLISHED" } } },
      select: { name: true, slug: true },
      orderBy: { name: "asc" },
    }),
    client.category.findMany({
      where: { active: true, venues: { some: { status: "PUBLISHED" } } },
      select: { name: true, slug: true },
      orderBy: { name: "asc" },
    }),
    client.tag.findMany({
      where: {
        active: true,
        OR: [
          { events: { some: { event: { status: "PUBLISHED" } } } },
          { venues: { some: { venue: { status: "PUBLISHED" } } } },
        ],
      },
      select: { name: true, slug: true },
      orderBy: { name: "asc" },
      take: 30,
    }),
    client.venue.findMany({
      where: { status: "PUBLISHED" },
      select: { name: true, slug: true },
      orderBy: { name: "asc" },
      take: 100,
    }),
  ]);
  return { neighborhoods, categories, tags, venues };
}
