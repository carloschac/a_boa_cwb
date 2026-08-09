import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { normalizeDatabaseUrl } from "../src/lib/db/connection-string";

config({ path: ".env.local", override: true, quiet: true });

const authorizedSlugs = [
  "james-bar",
  "janela-bar-prudente",
  "ruina-bar",
  "pedrao-bar",
  "portal-kirin",
  "boteco-do-didi",
  "paradoja-karaoke-bar",
  "bar-do-alemao",
] as const;

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) throw new Error("DATABASE_URL ausente");
const target = new URL(rawUrl);
if (target.pathname.replace(/^\//, "") !== "neondb")
  throw new Error("Operação permitida somente no banco neondb");

async function main() {
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: normalizeDatabaseUrl(rawUrl) }),
  });
  const apply = process.argv.includes("--apply");
  try {
  const [venues, publishedEvents, admin] = await Promise.all([
    db.venue.findMany({
      where: { slug: { in: [...authorizedSlugs] } },
      select: {
        id: true,
        slug: true,
        name: true,
        status: true,
        publishedAt: true,
        brand: { select: { slug: true } },
      },
      orderBy: { slug: "asc" },
    }),
    db.event.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        startAt: true,
        endAt: true,
        venue: { select: { name: true, slug: true } },
        sources: {
          where: { isPrimary: true },
          select: {
            agendaSource: { select: { name: true, type: true } },
            sourceUrl: true,
          },
          take: 1,
        },
      },
      orderBy: { slug: "asc" },
    }),
    db.user.findFirst({
      where: { globalRole: "ADMIN" },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const found = new Set(venues.map(({ slug }) => slug));
  const missing = authorizedSlugs.filter((slug) => !found.has(slug));
  if (missing.length) throw new Error(`Slugs ausentes: ${missing.join(", ")}`);
  if (!admin) throw new Error("Nenhum administrador disponível para auditoria");

  console.log(JSON.stringify({
    mode: apply ? "apply" : "dry-run",
    database: target.pathname.slice(1),
    host: target.hostname.replace(/^(.{4}).*(.{4})$/, "$1…$2"),
    venues,
    publishedEvents,
    eventArchiveReason: "Agenda será atualizada posteriormente",
    slugUniquenessGuaranteedBy: "Venue_slug_key",
  }, null, 2));

  if (!apply) process.exitCode = 2;
  else {
    await db.$transaction(async (tx) => {
      for (const venue of venues) {
        if (venue.status === "PUBLISHED") continue;
        const after = await tx.venue.update({
          where: { id: venue.id },
          data: { status: "PUBLISHED" },
          select: { id: true, slug: true, status: true, publishedAt: true },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: admin.id,
            action: "PUBLISH",
            entityType: "Venue",
            entityId: venue.id,
            beforeData: { slug: venue.slug, status: venue.status },
            afterData: { slug: after.slug, status: after.status },
            metadata: { operation: "publish-real-catalog", authorized: true },
          },
        });
      }
      for (const event of publishedEvents) {
        const after = await tx.event.update({
          where: { id: event.id },
          data: { status: "ARCHIVED" },
          select: { id: true, slug: true, status: true },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: admin.id,
            action: "ARCHIVE",
            entityType: "Event",
            entityId: event.id,
            beforeData: { slug: event.slug, status: event.status },
            afterData: { slug: after.slug, status: after.status },
            metadata: {
              operation: "publish-real-catalog",
              reason: "Agenda será atualizada posteriormente",
            },
          },
        });
      }
    });
    console.log("Operação concluída.");
  }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha inesperada");
  process.exitCode = 1;
});
