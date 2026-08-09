"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { writeAudit } from "@/features/audit/audit";
import {
  agendaSourceSchema,
  categorySchema,
  citySchema,
  neighborhoodSchema,
  tagSchema,
  venueSchema,
} from "@/features/catalog/validation";
import { buildVenueData } from "@/features/catalog/venue-data";
import { buildEventData, eventSchema } from "@/features/events/event-domain";
import { setPrimaryEventSource } from "@/features/events/event-source-service";
import { getPrisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  actionError,
  checked,
  optionalNumber,
  optionalText,
  text,
  weightedTags,
  withMessage,
} from "./form-utils";

type BasicModule = "cidades" | "bairros" | "categorias" | "tags";

function done(path: string, message: string) {
  revalidatePath(path);
  redirect(withMessage(path, "success", message));
}

function failed(path: string, error: unknown): never {
  redirect(withMessage(path, "error", actionError(error)));
}

function basePath(
  module: BasicModule | "estabelecimentos" | "fontes" | "eventos",
) {
  return `/admin/${module}`;
}

export async function saveCity(id: string | null, formData: FormData) {
  const actor = await requireAdmin();
  const path = basePath("cidades");
  try {
    const data = citySchema.parse({
      name: text(formData, "name"),
      slug: text(formData, "slug"),
      stateCode: text(formData, "stateCode"),
      countryCode: text(formData, "countryCode"),
      timezone: text(formData, "timezone"),
      active: checked(formData, "active"),
    });
    await getPrisma().$transaction(async (tx) => {
      const before = id
        ? await tx.city.findUniqueOrThrow({ where: { id } })
        : undefined;
      const after = id
        ? await tx.city.update({ where: { id }, data })
        : await tx.city.create({ data });
      await writeAudit(tx, {
        actorUserId: actor.id,
        action: id ? "UPDATE" : "CREATE",
        entityType: "City",
        entityId: after.id,
        before,
        after,
      });
    });
  } catch (error) {
    failed(path, error);
  }
  done(path, id ? "Cidade atualizada" : "Cidade criada");
}

export async function saveNeighborhood(id: string | null, formData: FormData) {
  const actor = await requireAdmin();
  const path = basePath("bairros");
  try {
    const data = neighborhoodSchema.parse({
      cityId: text(formData, "cityId"),
      name: text(formData, "name"),
      slug: text(formData, "slug"),
      active: checked(formData, "active"),
    });
    await getPrisma().$transaction(async (tx) => {
      const before = id
        ? await tx.neighborhood.findUniqueOrThrow({ where: { id } })
        : undefined;
      const after = id
        ? await tx.neighborhood.update({ where: { id }, data })
        : await tx.neighborhood.create({ data });
      await writeAudit(tx, {
        actorUserId: actor.id,
        action: id ? "UPDATE" : "CREATE",
        entityType: "Neighborhood",
        entityId: after.id,
        before,
        after,
      });
    });
  } catch (error) {
    failed(path, error);
  }
  done(path, id ? "Bairro atualizado" : "Bairro criado");
}

export async function saveCategory(id: string | null, formData: FormData) {
  const actor = await requireAdmin();
  const path = basePath("categorias");
  try {
    const data = categorySchema.parse({
      name: text(formData, "name"),
      slug: text(formData, "slug"),
      active: checked(formData, "active"),
    });
    await getPrisma().$transaction(async (tx) => {
      const before = id
        ? await tx.category.findUniqueOrThrow({ where: { id } })
        : undefined;
      const after = id
        ? await tx.category.update({ where: { id }, data })
        : await tx.category.create({ data });
      await writeAudit(tx, {
        actorUserId: actor.id,
        action: id ? "UPDATE" : "CREATE",
        entityType: "Category",
        entityId: after.id,
        before,
        after,
      });
    });
  } catch (error) {
    failed(path, error);
  }
  done(path, id ? "Categoria atualizada" : "Categoria criada");
}

export async function saveTag(id: string | null, formData: FormData) {
  const actor = await requireAdmin();
  const path = basePath("tags");
  try {
    const data = tagSchema.parse({
      name: text(formData, "name"),
      slug: text(formData, "slug"),
      category: text(formData, "category"),
      active: checked(formData, "active"),
    });
    await getPrisma().$transaction(async (tx) => {
      const before = id
        ? await tx.tag.findUniqueOrThrow({ where: { id } })
        : undefined;
      const after = id
        ? await tx.tag.update({ where: { id }, data })
        : await tx.tag.create({ data });
      await writeAudit(tx, {
        actorUserId: actor.id,
        action: id ? "UPDATE" : "CREATE",
        entityType: "Tag",
        entityId: after.id,
        before,
        after,
      });
    });
  } catch (error) {
    failed(path, error);
  }
  done(path, id ? "Tag atualizada" : "Tag criada");
}

export async function setBasicActive(
  module: BasicModule,
  id: string,
  active: boolean,
) {
  const actor = await requireAdmin();
  const path = basePath(module);
  try {
    await getPrisma().$transaction(async (tx) => {
      if (module === "cidades") {
        const before = await tx.city.findUniqueOrThrow({ where: { id } });
        const after = await tx.city.update({ where: { id }, data: { active } });
        await writeAudit(tx, {
          actorUserId: actor.id,
          action: active ? "ACTIVATE" : "DEACTIVATE",
          entityType: "City",
          entityId: id,
          before,
          after,
        });
      } else if (module === "bairros") {
        const before = await tx.neighborhood.findUniqueOrThrow({
          where: { id },
        });
        const after = await tx.neighborhood.update({
          where: { id },
          data: { active },
        });
        await writeAudit(tx, {
          actorUserId: actor.id,
          action: active ? "ACTIVATE" : "DEACTIVATE",
          entityType: "Neighborhood",
          entityId: id,
          before,
          after,
        });
      } else if (module === "categorias") {
        const before = await tx.category.findUniqueOrThrow({ where: { id } });
        const after = await tx.category.update({
          where: { id },
          data: { active },
        });
        await writeAudit(tx, {
          actorUserId: actor.id,
          action: active ? "ACTIVATE" : "DEACTIVATE",
          entityType: "Category",
          entityId: id,
          before,
          after,
        });
      } else {
        const before = await tx.tag.findUniqueOrThrow({ where: { id } });
        const after = await tx.tag.update({ where: { id }, data: { active } });
        await writeAudit(tx, {
          actorUserId: actor.id,
          action: active ? "ACTIVATE" : "DEACTIVATE",
          entityType: "Tag",
          entityId: id,
          before,
          after,
        });
      }
    });
  } catch (error) {
    failed(path, error);
  }
  done(path, active ? "Registro ativado" : "Registro desativado");
}

export async function saveVenue(id: string | null, formData: FormData) {
  const actor = await requireAdmin();
  const path = basePath("estabelecimentos");
  try {
    const parsed = venueSchema.parse({
      name: text(formData, "name"),
      slug: text(formData, "slug"),
      description: optionalText(formData, "description"),
      cityId: text(formData, "cityId"),
      neighborhoodId: text(formData, "neighborhoodId"),
      categoryId: optionalText(formData, "categoryId"),
      brandId: optionalText(formData, "brandId"),
      branchName: optionalText(formData, "branchName"),
      addressLine: text(formData, "addressLine"),
      postalCode: optionalText(formData, "postalCode"),
      latitude: optionalNumber(formData, "latitude"),
      externalUrl: optionalText(formData, "externalUrl"),
      longitude: optionalNumber(formData, "longitude"),
      priceLevel: optionalNumber(formData, "priceLevel"),
      status: text(formData, "status"),
      tags: weightedTags(formData),
    });
    const built = buildVenueData(parsed);
    const { tags, ...data } = built;
    await getPrisma().$transaction(async (tx) => {
      const before = id
        ? await tx.venue.findUniqueOrThrow({
            where: { id },
            include: { tags: true },
          })
        : undefined;
      const after = id
        ? await tx.venue.update({
            where: { id },
            data: {
              ...data,
              tags: {
                deleteMany: {},
                create: tags.map((tag) => ({
                  tagId: tag.tagId,
                  weight: tag.weight,
                })),
              },
            },
            include: { tags: true },
          })
        : await tx.venue.create({
            data: {
              ...data,
              tags: {
                create: tags.map((tag) => ({
                  tagId: tag.tagId,
                  weight: tag.weight,
                })),
              },
            },
            include: { tags: true },
          });
      await writeAudit(tx, {
        actorUserId: actor.id,
        action:
          after.status === "PUBLISHED" && before?.status !== "PUBLISHED"
            ? "PUBLISH"
            : id
              ? "UPDATE"
              : "CREATE",
        entityType: "Venue",
        entityId: after.id,
        before,
        after,
      });
    });
  } catch (error) {
    failed(path, error);
  }
  revalidatePath("/estabelecimentos");
  done(path, id ? "Estabelecimento atualizado" : "Estabelecimento criado");
}

export async function saveAgendaSource(id: string | null, formData: FormData) {
  const actor = await requireAdmin();
  const path = basePath("fontes");
  try {
    const verified = optionalText(formData, "lastVerifiedAt");
    const data = agendaSourceSchema.parse({
      venueId: optionalText(formData, "venueId"),
      name: text(formData, "name"),
      type: text(formData, "type"),
      sourceUrl: optionalText(formData, "sourceUrl"),
      defaultConfidence: optionalNumber(formData, "defaultConfidence"),
      lastVerifiedAt: verified ? new Date(verified) : undefined,
      status: text(formData, "status"),
    });
    const sourceData = {
      name: data.name,
      type: data.type,
      status: data.status,
      venueId: data.venueId ?? null,
      sourceUrl: data.sourceUrl ?? null,
      defaultConfidence: data.defaultConfidence,
      lastVerifiedAt: data.lastVerifiedAt ?? null,
    };
    await getPrisma().$transaction(async (tx) => {
      const before = id
        ? await tx.agendaSource.findUniqueOrThrow({ where: { id } })
        : undefined;
      const after = id
        ? await tx.agendaSource.update({ where: { id }, data: sourceData })
        : await tx.agendaSource.create({
            data: { ...sourceData, createdById: actor.id },
          });
      await writeAudit(tx, {
        actorUserId: actor.id,
        action: id ? "UPDATE" : "CREATE",
        entityType: "AgendaSource",
        entityId: after.id,
        before,
        after,
      });
    });
  } catch (error) {
    failed(path, error);
  }
  done(path, id ? "Fonte atualizada" : "Fonte criada");
}

export async function saveEvent(id: string | null, formData: FormData) {
  const actor = await requireAdmin();
  const path = basePath("eventos");
  let duplicate = false;
  try {
    const parsed = eventSchema.parse({
      venueId: text(formData, "venueId"),
      title: text(formData, "title"),
      slug: text(formData, "slug"),
      description: optionalText(formData, "description"),
      startLocal: text(formData, "startLocal"),
      lastEntryLocal: optionalText(formData, "lastEntryLocal"),
      endLocal: optionalText(formData, "endLocal"),
      hasOpenBar: checked(formData, "hasOpenBar"),
      openBarDescription: optionalText(formData, "openBarDescription"),
      openBarStartLocal: optionalText(formData, "openBarStartLocal"),
      openBarEndLocal: optionalText(formData, "openBarEndLocal"),
      timezone: text(formData, "timezone"),
      priceMin: optionalNumber(formData, "priceMin"),
      priceMax: optionalNumber(formData, "priceMax"),
      isFree: checked(formData, "isFree"),
      externalUrl: optionalText(formData, "externalUrl"),
      status: text(formData, "status"),
      tags: weightedTags(formData),
      primarySourceId: optionalText(formData, "primarySourceId"),
    });
    const built = buildEventData(parsed);
    const { tags, primarySourceId, ...data } = built;
    await getPrisma().$transaction(async (tx) => {
      duplicate = Boolean(
        await tx.event.findFirst({
          where: {
            deduplicationKey: data.deduplicationKey,
            ...(id ? { id: { not: id } } : {}),
          },
          select: { id: true },
        }),
      );
      const before = id
        ? await tx.event.findUniqueOrThrow({
            where: { id },
            include: { tags: true, sources: true },
          })
        : undefined;
      const after = id
        ? await tx.event.update({
            where: { id },
            data: {
              ...data,
              approvedById: data.status === "PUBLISHED" ? actor.id : null,
              tags: {
                deleteMany: {},
                create: tags.map((tag) => ({
                  tagId: tag.tagId,
                  weight: tag.weight,
                })),
              },
            },
            include: { tags: true },
          })
        : await tx.event.create({
            data: {
              ...data,
              createdById: actor.id,
              approvedById: data.status === "PUBLISHED" ? actor.id : null,
              tags: {
                create: tags.map((tag) => ({
                  tagId: tag.tagId,
                  weight: tag.weight,
                })),
              },
            },
            include: { tags: true },
          });
      if (primarySourceId) {
        await setPrimaryEventSource(tx, {
          eventId: after.id,
          venueId: after.venueId,
          agendaSourceId: primarySourceId,
        });
      }
      const action =
        after.status === "PUBLISHED" && before?.status !== "PUBLISHED"
          ? "PUBLISH"
          : after.status === "CANCELLED" && before?.status !== "CANCELLED"
            ? "CANCEL"
            : id
              ? "UPDATE"
              : "CREATE";
      await writeAudit(tx, {
        actorUserId: actor.id,
        action,
        entityType: "Event",
        entityId: after.id,
        before,
        after,
        metadata: { duplicateWarning: duplicate, primarySourceId },
      });
    });
  } catch (error) {
    failed(path, error);
  }
  revalidatePath("/eventos");
  if (duplicate)
    redirect(
      withMessage(
        path,
        "warning",
        "Evento salvo; possivel duplicidade deterministica encontrada",
      ),
    );
  done(path, id ? "Evento atualizado" : "Evento criado");
}
