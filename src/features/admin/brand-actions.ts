"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { writeAudit } from "@/features/audit/audit";
import { venueBrandSchema } from "@/features/catalog/validation";
import { getPrisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  actionError,
  optionalText,
  text,
  withMessage,
} from "./form-utils";

const path = "/admin/marcas";

function fail(error: unknown): never {
  redirect(withMessage(path, "error", actionError(error)));
}

export async function saveVenueBrand(id: string | null, formData: FormData) {
  const actor = await requireAdmin();
  try {
    const parsed = venueBrandSchema.parse({
      name: text(formData, "name"),
      slug: text(formData, "slug"),
      description: optionalText(formData, "description"),
      websiteUrl: optionalText(formData, "websiteUrl"),
      status: text(formData, "status"),
    });
    const data = {
      name: parsed.name,
      slug: parsed.slug,
      description: parsed.description ?? null,
      websiteUrl: parsed.websiteUrl ?? null,
      status: parsed.status,
    };
    await getPrisma().$transaction(async (tx) => {
      const before = id
        ? await tx.venueBrand.findUniqueOrThrow({ where: { id } })
        : undefined;
      const after = id
        ? await tx.venueBrand.update({ where: { id }, data })
        : await tx.venueBrand.create({ data });
      await writeAudit(tx, {
        actorUserId: actor.id,
        action: id ? "UPDATE" : "CREATE",
        entityType: "VenueBrand",
        entityId: after.id,
        before,
        after,
      });
    });
  } catch (error) {
    fail(error);
  }
  revalidatePath(path);
  redirect(
    withMessage(path, "success", id ? "Marca atualizada" : "Marca criada"),
  );
}

export async function setVenueBrandStatus(
  id: string,
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED",
) {
  const actor = await requireAdmin();
  try {
    await getPrisma().$transaction(async (tx) => {
      const before = await tx.venueBrand.findUniqueOrThrow({ where: { id } });
      const after = await tx.venueBrand.update({
        where: { id },
        data: { status },
      });
      await writeAudit(tx, {
        actorUserId: actor.id,
        action:
          status === "ACTIVE"
            ? "ACTIVATE"
            : status === "ARCHIVED"
              ? "ARCHIVE"
              : "DEACTIVATE",
        entityType: "VenueBrand",
        entityId: id,
        before,
        after,
      });
    });
  } catch (error) {
    fail(error);
  }
  revalidatePath(path);
  revalidatePath(`${path}/${id}`);
  redirect(withMessage(`${path}/${id}`, "success", "Status atualizado"));
}
