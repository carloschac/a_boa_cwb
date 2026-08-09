import type { MetadataRoute } from "next";
import { getPrisma } from "@/lib/db/prisma";
const baseUrl = process.env.AUTH_URL ?? "http://localhost:3000";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = getPrisma();
  const [venues, events] = await Promise.all([
    db.venue.findMany({
      where: { status: "PUBLISHED" },
      select: { slug: true, updatedAt: true },
    }),
    db.event.findMany({
      where: { status: "PUBLISHED", venue: { status: "PUBLISHED" } },
      select: { slug: true, updatedAt: true },
    }),
  ]);
  return [
    { url: baseUrl, lastModified: new Date(), priority: 1 },
    {
      url: `${baseUrl}/estabelecimentos`,
      lastModified: new Date(),
      priority: 0.8,
    },
    { url: `${baseUrl}/eventos`, lastModified: new Date(), priority: 0.8 },
    ...venues.map((v) => ({
      url: `${baseUrl}/estabelecimentos/${v.slug}`,
      lastModified: v.updatedAt,
      priority: 0.7,
    })),
    ...events.map((e) => ({
      url: `${baseUrl}/eventos/${e.slug}`,
      lastModified: e.updatedAt,
      priority: 0.7,
    })),
  ];
}
