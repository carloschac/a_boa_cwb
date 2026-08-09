"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { writeAudit } from "@/features/audit/audit";
import { logSecurityEvent } from "@/features/security/monitor";
import { isAdminEmailAllowed } from "@/lib/auth/permissions";
import { requireAdmin } from "@/lib/auth/require-admin";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";

const roleChangeSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["USER", "ADMIN"]),
});

export async function changeUserRole(userId: string, role: "USER" | "ADMIN") {
  const actor = await requireAdmin();
  const input = roleChangeSchema.parse({ userId, role });
  if (actor.id === input.userId)
    throw new Error("Não é permitido alterar o próprio papel");
  const db = getPrisma();
  await db.$transaction(async (tx) => {
    const before = await tx.user.findUniqueOrThrow({ where: { id: input.userId } });
    if (input.role === "ADMIN" && !isAdminEmailAllowed(before.email))
      throw new Error("E-mail fora da allowlist administrativa");
    if (before.globalRole === input.role) return;
    const after = await tx.user.update({
      where: { id: input.userId },
      data: { globalRole: input.role },
    });
    const revokedSessions = await tx.session.deleteMany({
      where: { userId: input.userId },
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      action: "ADMIN_ROLE_CHANGE",
      entityType: "User",
      entityId: input.userId,
      before: { globalRole: before.globalRole },
      after: { globalRole: after.globalRole },
      metadata: { revokedSessions: revokedSessions.count },
    });
  });
  logSecurityEvent("ADMIN_ROLE_CHANGED", {
    actorUserId: actor.id,
    targetUserId: input.userId,
    role: input.role,
  });
  revalidatePath("/admin/usuarios");
}

export async function revokeUserSessions(userId: string) {
  const actor = await requireAdmin();
  if (actor.id === userId)
    throw new Error("Use a página Segurança para encerrar suas próprias sessões");
  const db = getPrisma();
  await db.$transaction(async (tx) => {
    await tx.user.findUniqueOrThrow({ where: { id: userId } });
    const result = await tx.session.deleteMany({ where: { userId } });
    await writeAudit(tx, {
      actorUserId: actor.id,
      action: "ADMIN_SESSION_REVOKE",
      entityType: "User",
      entityId: userId,
      metadata: { revokedSessions: result.count },
    });
  });
  logSecurityEvent("SESSION_REVOKED", { actorUserId: actor.id, targetUserId: userId });
  revalidatePath("/admin/usuarios");
}

export async function revokeMySessions() {
  const user = await requireUser();
  const db = getPrisma();
  await db.$transaction(async (tx) => {
    const result = await tx.session.deleteMany({ where: { userId: user.id } });
    await writeAudit(tx, {
      actorUserId: user.id,
      action: "SELF_SESSION_REVOKE",
      entityType: "User",
      entityId: user.id,
      metadata: { revokedSessions: result.count },
    });
  });
  logSecurityEvent("SESSION_REVOKED", { actorUserId: user.id, self: true });
  redirect("/entrar");
}
