import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { auth } from "@/lib/auth/config";
import { AppShell } from "@/components/layout/app-shell";
import { PartnerNav } from "@/components/partner/partner-ui";

export default async function PartnerLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  return (
    <AppShell tone="dark">
      <PartnerNav />
      {children}
    </AppShell>
  );
}
