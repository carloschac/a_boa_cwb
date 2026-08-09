import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { writeAudit } from "../src/features/audit/audit";
import { buildVenueData } from "../src/features/catalog/venue-data";
import { venueSchema } from "../src/features/catalog/validation";
import { normalizeDatabaseUrl } from "../src/lib/db/connection-string";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL ausente");
const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: normalizeDatabaseUrl(connectionString),
  }),
});
const apply = process.argv.includes("--apply");
const janelaBrand = {
  name: "Janela Bar",
  slug: "janela-bar",
  description:
    "Rede de bares com bebidas, hambúrgueres, chope e entretenimento.",
  websiteUrl: "https://janelabar.com.br/",
  status: "ACTIVE" as const,
};

const fakeEventSlugs = [
  "noite-de-jazz-solar",
  "roda-acustica-inverno",
  "baile-prisma",
  "cafe-discotecagem",
  "mostra-novos-sons",
  "quinta-instrumental",
  "quintal-eletronico",
  "festival-cores-cidade",
  "manha-de-vinil",
  "cinema-e-conversa",
] as const;
const fakeVenueSlugs = [
  "estacao-aurora",
  "quintal-do-pinheiro",
  "casa-prisma",
  "mirante-41",
  "galpao-das-araucarias",
] as const;
const allowedVenueSlugs = [
  "james-bar",
  "janela-bar-prudente",
  "ruina-bar",
  "pedrao-bar",
  "portal-kirin",
  "boteco-do-didi",
  "paradoja-karaoke-bar",
  "bar-do-alemao",
] as const;
const neighborhoodByVenue: Record<(typeof allowedVenueSlugs)[number], string> = {
  "james-bar": "centro",
  "janela-bar-prudente": "centro",
  "ruina-bar": "bigorrilho",
  "pedrao-bar": "jardim-botanico",
  "portal-kirin": "centro",
  "boteco-do-didi": "reboucas",
  "paradoja-karaoke-bar": "sao-francisco",
  "bar-do-alemao": "sao-francisco",
};
const addressByVenue: Partial<
  Record<(typeof allowedVenueSlugs)[number], string>
> = {
  "janela-bar-prudente": "Alameda Prudente de Moraes, 1295",
};

type ExtractedVenue = {
  name: string;
  slug: string;
  description: string | null;
  addressLine: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  externalUrl: string | null;
  instagramUrl: string | null;
  confidence: number;
  suggestedTags: string[];
  sourceUrls: Array<{ url: string; sourceType: string }>;
};

function mainSource(venue: ExtractedVenue) {
  const priority = [
    "OFFICIAL_WEBSITE",
    "OFFICIAL_LINK_HUB",
    "INSTAGRAM",
    "COMPLEMENTARY_DIRECTORY",
    "EDITORIAL",
    "INSTITUTIONAL",
  ];
  return [...venue.sourceUrls].sort(
    (a, b) => priority.indexOf(a.sourceType) - priority.indexOf(b.sourceType),
  )[0];
}

async function preview() {
  const [admin, city, category, tags, fakeEvents, fakeVenues, realVenues] =
    await Promise.all([
      prisma.user.findUnique({
        where: { email: "admin.seed@aboacwb.local" },
        select: { id: true, email: true, globalRole: true },
      }),
      prisma.city.findUnique({ where: { slug: "curitiba-pr" } }),
      prisma.category.findUnique({ where: { slug: "bar" } }),
      prisma.tag.findMany({
        where: {
          slug: {
            in: [
              "musica-ao-vivo",
              "dancar",
              "para-conversar",
              "ao-ar-livre",
              "alternativo",
            ],
          },
          active: true,
        },
        orderBy: { slug: "asc" },
      }),
      prisma.event.findMany({
        where: { slug: { in: [...fakeEventSlugs] } },
        include: {
          createdBy: { select: { email: true } },
          venue: { select: { slug: true } },
          sources: { include: { agendaSource: true } },
          _count: { select: { externalClicks: true, linkedDrafts: true } },
        },
        orderBy: { slug: "asc" },
      }),
      prisma.venue.findMany({
        where: { slug: { in: [...fakeVenueSlugs] } },
        include: {
          events: { select: { slug: true } },
          agendaSources: { select: { id: true, name: true, sourceUrl: true } },
          _count: {
            select: {
              claims: true,
              memberships: true,
              drafts: true,
              externalClicks: true,
            },
          },
        },
        orderBy: { slug: "asc" },
      }),
      prisma.venue.findMany({
        where: { slug: { in: [...allowedVenueSlugs] } },
        include: {
          city: true,
          neighborhood: true,
          category: true,
          brand: true,
          tags: { include: { tag: true } },
          agendaSources: true,
        },
      }),
    ]);
  if (!admin || admin.globalRole !== "ADMIN")
    throw new Error("Administrador do seed ausente");
  if (!city) throw new Error("Cidade curitiba-pr ausente");
  if (!category?.active) throw new Error("Categoria bar ativa ausente");
  if (tags.length !== 5) throw new Error("Uma ou mais tags autorizadas ausentes");
  if (fakeEvents.length !== fakeEventSlugs.length)
    throw new Error("A lista de eventos encontrados difere dos dez autorizados");
  for (const event of fakeEvents) {
    if (
      event.createdBy?.email !== "admin.seed@aboacwb.local" ||
      event.externalUrl !== "https://example.com/evento-ficticio" ||
      !event.description?.startsWith("Evento ficticio da agenda piloto") ||
      event._count.externalClicks ||
      event._count.linkedDrafts
    )
      throw new Error(`Evento ${event.slug} não passou na classificação segura`);
  }
  if (fakeVenues.length !== fakeVenueSlugs.length)
    throw new Error(
      "A lista de estabelecimentos encontrados difere dos cinco autorizados",
    );
  for (const venue of fakeVenues) {
    const hasUnexpectedEvent = venue.events.some(
      ({ slug }) => !fakeEventSlugs.includes(slug as (typeof fakeEventSlugs)[number]),
    );
    if (
      venue.externalUrl !== "https://example.com/estabelecimento-ficticio" ||
      hasUnexpectedEvent ||
      venue._count.claims ||
      venue._count.memberships ||
      venue._count.drafts ||
      venue._count.externalClicks
    )
      throw new Error(
        `Estabelecimento ${venue.slug} não passou na classificação segura`,
      );
  }
  return { admin, city, category, tags, fakeEvents, fakeVenues, realVenues };
}

async function execute() {
  const checked = await preview();
  const venuesPath = path.resolve("data/extracted/venues.json");
  const extracted = JSON.parse(
    fs.readFileSync(venuesPath, "utf8"),
  ) as ExtractedVenue[];
  const authorized = extracted.filter((venue) =>
    allowedVenueSlugs.includes(
      venue.slug as (typeof allowedVenueSlugs)[number],
    ),
  );
  if (authorized.length !== allowedVenueSlugs.length)
    throw new Error("venues.json não contém exatamente os oito slugs autorizados");
  const extractedBySlug = new Map(authorized.map((venue) => [venue.slug, venue]));
  for (const existing of checked.realVenues) {
    const expected = extractedBySlug.get(existing.slug);
    if (!expected) throw new Error(`Slug real não autorizado: ${existing.slug}`);
    const slug = existing.slug as (typeof allowedVenueSlugs)[number];
    const expectedTags = [...expected.suggestedTags].sort().join(",");
    const actualTags = existing.tags
      .map(({ tag }) => tag.slug)
      .sort()
      .join(",");
    const expectedSource = mainSource(expected)?.url ?? null;
    const sourceUrls = existing.agendaSources.map((source) => source.sourceUrl);
    const coordinate = (value: unknown) =>
      Number(Number(value ?? 0).toFixed(6));
    const coordinatesMatch =
      coordinate(existing.latitude) === coordinate(expected.latitude) &&
      coordinate(existing.longitude) === coordinate(expected.longitude);
    const differences = [
      existing.name !== expected.name && "name",
      existing.description !== expected.description && "description",
      existing.status !== "DRAFT" && "status",
      existing.cityId !== checked.city.id && "city",
      existing.neighborhood.slug !== neighborhoodByVenue[slug] &&
        "neighborhood",
      existing.category?.slug !== "bar" && "category",
      existing.addressLine !==
        (addressByVenue[slug] ?? expected.addressLine) && "addressLine",
      existing.postalCode !== expected.postalCode && "postalCode",
      existing.externalUrl !== expected.externalUrl && "externalUrl",
      !coordinatesMatch && "coordinates",
      actualTags !== expectedTags && "tags",
      !sourceUrls.includes(expectedSource) && "source",
    ].filter(Boolean);
    if (differences.length)
      throw new Error(
        `Estabelecimento ${existing.slug} diverge em ${differences.join(", ")}; atualização automática recusada`,
      );
    if (
      slug === "janela-bar-prudente" &&
      ((existing.branchName !== null && existing.branchName !== "Prudente") ||
        (existing.brand !== null && existing.brand.slug !== janelaBrand.slug))
    )
      throw new Error(
        "Janela Bar Prudente possui marca ou unidade conflitante; atualização recusada",
      );
  }

  const previewData = {
    mode: apply ? "apply" : "preview",
    city: { id: checked.city.id, before: checked.city.name, after: "Curitiba" },
    neighborhoods: ["jardim-botanico", "bigorrilho"],
    brand: janelaBrand,
    fakeEvents: checked.fakeEvents.map((event) => ({
      id: event.id,
      slug: event.slug,
      from: event.status,
      to: "ARCHIVED",
    })),
    fakeVenues: checked.fakeVenues.map((venue) => ({
      id: venue.id,
      slug: venue.slug,
      from: venue.status,
      to: "ARCHIVED",
    })),
    realVenues: authorized.map((venue) => ({
      slug: venue.slug,
      neighborhood: neighborhoodByVenue[
        venue.slug as (typeof allowedVenueSlugs)[number]
      ],
      address:
        addressByVenue[venue.slug as (typeof allowedVenueSlugs)[number]] ??
        venue.addressLine,
      status: "DRAFT",
      tags: venue.suggestedTags,
      source: mainSource(venue)?.url,
      operation: (() => {
        const current = checked.realVenues.find(
          (item) => item.slug === venue.slug,
        );
        if (!current) return "create";
        if (
          venue.slug === "janela-bar-prudente" &&
          (current.brand?.slug !== janelaBrand.slug ||
            current.branchName !== "Prudente")
        )
          return "link-brand-if-missing";
        return "preserve";
      })(),
    })),
  };
  console.log(JSON.stringify(previewData, null, 2));
  if (!apply) return;

  const result = await prisma.$transaction(
    async (tx) => {
      const actorUserId = checked.admin.id;
      const existingBrand = await tx.venueBrand.findUnique({
        where: { slug: janelaBrand.slug },
      });
      if (
        existingBrand &&
        (existingBrand.name !== janelaBrand.name ||
          existingBrand.description !== janelaBrand.description ||
          existingBrand.websiteUrl !== janelaBrand.websiteUrl ||
          existingBrand.status !== janelaBrand.status)
      )
        throw new Error("Marca janela-bar existente diverge dos dados autorizados");
      const brand =
        existingBrand ??
        (await tx.venueBrand.create({
          data: janelaBrand,
        }));
      if (!existingBrand)
        await writeAudit(tx, {
          actorUserId,
          action: "VENUE_BRAND_CREATE",
          entityType: "VenueBrand",
          entityId: brand.id,
          after: brand,
          metadata: { source: "data/reports/initial-venue-extraction-report.md" },
        });
      const city =
        checked.city.name === "Curitiba"
          ? checked.city
          : await tx.city.update({
              where: { id: checked.city.id },
              data: { name: "Curitiba" },
            });
      if (checked.city.name !== "Curitiba")
        await writeAudit(tx, {
          actorUserId,
          action: "CITY_UPDATE",
          entityType: "City",
          entityId: city.id,
          before: checked.city,
          after: city,
          metadata: { operation: "real-catalog-reconciliation" },
        });

      const neighborhoods = new Map<string, string>();
      for (const item of [
        { name: "Jardim Botânico", slug: "jardim-botanico" },
        { name: "Bigorrilho", slug: "bigorrilho" },
      ]) {
        const existing = await tx.neighborhood.findUnique({
          where: {
            cityId_slug: { cityId: checked.city.id, slug: item.slug },
          },
        });
        const neighborhood =
          existing ??
          (await tx.neighborhood.create({
            data: { cityId: checked.city.id, ...item, active: true },
          }));
        if (!existing)
          await writeAudit(tx, {
            actorUserId,
            action: "NEIGHBORHOOD_CREATE",
            entityType: "Neighborhood",
            entityId: neighborhood.id,
            after: neighborhood,
          });
        neighborhoods.set(item.slug, neighborhood.id);
      }
      for (const slug of ["centro", "reboucas", "sao-francisco"]) {
        const neighborhood = await tx.neighborhood.findUniqueOrThrow({
          where: { cityId_slug: { cityId: checked.city.id, slug } },
        });
        neighborhoods.set(slug, neighborhood.id);
      }

      const archivedEvents: string[] = [];
      for (const before of checked.fakeEvents) {
        if (before.status === "ARCHIVED") {
          archivedEvents.push(before.slug);
          continue;
        }
        const after = await tx.event.update({
          where: { id: before.id },
          data: { status: "ARCHIVED", publishedAt: null },
        });
        await writeAudit(tx, {
          actorUserId,
          action: "EVENT_ARCHIVE",
          entityType: "Event",
          entityId: after.id,
          before,
          after,
          metadata: { classification: "seed-fictional" },
        });
        archivedEvents.push(after.slug);
      }

      const archivedVenues: string[] = [];
      for (const before of checked.fakeVenues) {
        if (before.status === "ARCHIVED") {
          archivedVenues.push(before.slug);
          continue;
        }
        const after = await tx.venue.update({
          where: { id: before.id },
          data: { status: "ARCHIVED", publishedAt: null },
        });
        await writeAudit(tx, {
          actorUserId,
          action: "VENUE_ARCHIVE",
          entityType: "Venue",
          entityId: after.id,
          before,
          after,
          metadata: { classification: "seed-fictional" },
        });
        archivedVenues.push(after.slug);
      }

      const tagsBySlug = new Map(
        checked.tags.map((tag) => [tag.slug, tag.id]),
      );
      const existingBySlug = new Map(
        checked.realVenues.map((venue) => [venue.slug, venue]),
      );
      const createdVenues: string[] = [];
      const preservedVenues: string[] = [];
      for (const venue of authorized) {
        const slug = venue.slug as (typeof allowedVenueSlugs)[number];
        const existing = existingBySlug.get(slug);
        if (existing) {
          if (
            slug === "janela-bar-prudente" &&
            (existing.brandId !== brand.id ||
              existing.branchName !== "Prudente")
          ) {
            const after = await tx.venue.update({
              where: { id: existing.id },
              data: { brandId: brand.id, branchName: "Prudente" },
            });
            await writeAudit(tx, {
              actorUserId,
              action: "VENUE_UPDATE",
              entityType: "Venue",
              entityId: existing.id,
              before: existing,
              after,
              metadata: { operation: "link-janela-brand" },
            });
          }
          preservedVenues.push(slug);
          continue;
        }
        const tagInputs = venue.suggestedTags
          .filter((tagSlug) => tagsBySlug.has(tagSlug))
          .map((tagSlug, index) => ({
            tagId: tagsBySlug.get(tagSlug)!,
            weight: 80 - index * 10,
          }));
        const parsed = venueSchema.parse({
          name: venue.name,
          slug,
          description: venue.description ?? undefined,
          cityId: checked.city.id,
          neighborhoodId: neighborhoods.get(neighborhoodByVenue[slug]),
          categoryId: checked.category.id,
          addressLine: addressByVenue[slug] ?? venue.addressLine,
          postalCode: venue.postalCode ?? undefined,
          externalUrl: venue.externalUrl ?? undefined,
          latitude: venue.latitude ?? undefined,
          longitude: venue.longitude ?? undefined,
          status: "DRAFT",
          brandId: slug === "janela-bar-prudente" ? brand.id : undefined,
          branchName: slug === "janela-bar-prudente" ? "Prudente" : undefined,
          tags: tagInputs,
        });
        const built = buildVenueData(parsed);
        const { tags, ...data } = built;
        const created = await tx.venue.create({ data });
        for (const tag of tags)
          await tx.venueTag.create({
            data: { venueId: created.id, ...tag },
          });
        await writeAudit(tx, {
          actorUserId,
          action: "VENUE_CREATE",
          entityType: "Venue",
          entityId: created.id,
          after: { ...created, tags },
          metadata: { source: "data/extracted/venues.json" },
        });
        const source = mainSource(venue);
        if (source) {
          const agendaSource = await tx.agendaSource.create({
            data: {
              venueId: created.id,
              name: `Fonte cadastral — ${venue.name}`,
              type: "ADMIN_MANUAL",
              sourceUrl: source.url,
              defaultConfidence: venue.confidence,
              status: "ACTIVE",
              createdById: actorUserId,
            },
          });
          await writeAudit(tx, {
            actorUserId,
            action: "AGENDA_SOURCE_CREATE",
            entityType: "AgendaSource",
            entityId: agendaSource.id,
            after: agendaSource,
          });
        }
        createdVenues.push(created.slug);
      }
      return {
        city: city.name,
        brand: brand.slug,
        archivedEvents,
        archivedVenues,
        createdVenues,
        preservedVenues,
      };
    },
    { timeout: 60_000 },
  );
  console.log(JSON.stringify({ applied: result }, null, 2));
}

execute()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
