"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { preferenceInputSchema } from "./validation";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";

const values = (formData: FormData, name: string) =>
  formData.getAll(name).map(String).filter(Boolean);

export async function savePreferences(formData: FormData) {
  const user = await requireUser();
  const parsed = preferenceInputSchema.parse({
    categoryIds: values(formData, "categoryIds"),
    tagIds: values(formData, "tagIds"),
    neighborhoodIds: values(formData, "neighborhoodIds"),
    priceLevels: values(formData, "priceLevels"),
    skipped: formData.get("intent") === "skip",
  });
  const db = getPrisma();
  const [categories, tags, neighborhoods] = await Promise.all([
    db.category.findMany({ where: { id: { in: parsed.categoryIds }, active: true }, select: { id: true } }),
    db.tag.findMany({ where: { id: { in: parsed.tagIds }, active: true }, select: { id: true } }),
    db.neighborhood.findMany({ where: { id: { in: parsed.neighborhoodIds }, active: true }, select: { id: true } }),
  ]);
  await db.userPreferenceProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      onboardingStatus: parsed.skipped ? "SKIPPED" : "COMPLETED",
      priceLevels: parsed.priceLevels,
      completedAt: parsed.skipped ? null : new Date(),
      skippedAt: parsed.skipped ? new Date() : null,
      categories: { create: categories.map(({ id }) => ({ categoryId: id })) },
      tags: { create: tags.map(({ id }) => ({ tagId: id })) },
      neighborhoods: { create: neighborhoods.map(({ id }) => ({ neighborhoodId: id })) },
    },
    update: {
      onboardingStatus: parsed.skipped ? "SKIPPED" : "COMPLETED",
      priceLevels: parsed.priceLevels,
      completedAt: parsed.skipped ? null : new Date(),
      skippedAt: parsed.skipped ? new Date() : null,
      categories: { deleteMany: {}, create: categories.map(({ id }) => ({ categoryId: id })) },
      tags: { deleteMany: {}, create: tags.map(({ id }) => ({ tagId: id })) },
      neighborhoods: { deleteMany: {}, create: neighborhoods.map(({ id }) => ({ neighborhoodId: id })) },
    },
  });
  revalidatePath("/preferencias");
  revalidatePath("/para-voce");
  redirect(parsed.skipped ? "/inicio" : "/para-voce");
}

export async function toggleFavoriteVenue(venueId: string, returnTo: string) {
  const user = await requireUser();
  const db = getPrisma();
  const venue = await db.venue.findFirst({ where: { id: venueId, status: "PUBLISHED" }, select: { id: true } });
  if (!venue) throw new Error("Estabelecimento indisponível");
  const existing = await db.favoriteVenue.findUnique({
    where: { userId_venueId: { userId: user.id, venueId } },
  });
  if (existing) await db.favoriteVenue.delete({ where: { id: existing.id } });
  else await db.favoriteVenue.create({ data: { userId: user.id, venueId } });
  revalidatePath("/favoritos");
  revalidatePath("/para-voce");
  const safeReturnTo = ["/favoritos", "/para-voce", "/inicio", "/explorar"].includes(returnTo)
    ? returnTo
    : "/favoritos";
  revalidatePath(safeReturnTo);
}
