import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { auth } from "@/lib/auth/config";
import { AppShell } from "@/components/layout/app-shell";
import { MobileNavigation } from "@/components/layout/mobile-navigation";

export default async function AuthenticatedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/entrar");

  return (
    <>
      <MobileNavigation />
      <AppShell>{children}</AppShell>
    </>
  );
}
