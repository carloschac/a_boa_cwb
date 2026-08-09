import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";
import { logSecurityEvent } from "@/features/security/monitor";
import { canAccessAdminIdentity } from "@/lib/auth/permissions";

export async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  if (!canAccessAdminIdentity(session.user.globalRole, session.user.email)) {
    logSecurityEvent("ADMIN_ACCESS_DENIED", {
      userId: session.user.id,
      role: session.user.globalRole,
      allowlistConfigured: Boolean(process.env.ADMIN_EMAIL_ALLOWLIST),
    });
    redirect("/inicio");
  }
  return session.user;
}
