import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { auth } from "@/lib/auth/config";
import { canAccessAdminIdentity } from "@/lib/auth/permissions";
import { AppShell } from "@/components/layout/app-shell";
import { AdminNav } from "@/components/admin/admin-nav";
import { TestEnvironmentBanner } from "@/components/admin/test-environment-banner";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  if (!canAccessAdminIdentity(session.user.globalRole, session.user.email))
    redirect("/inicio");
  return (
    <AppShell tone="dark">
      <AdminNav />
      {process.env.DEV_TEST_MODE === "1" && <TestEnvironmentBanner />}
      {children}
    </AppShell>
  );
}
