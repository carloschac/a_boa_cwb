import type { ReactNode } from "react";

export function AppShell({
  children,
  tone = "themed",
}: {
  children: ReactNode;
  tone?: "themed" | "dark";
}) {
  return (
    <main
      className={
        tone === "dark"
          ? "operational-shell mx-auto min-h-screen w-full max-w-6xl px-4 py-8"
          : "mx-auto min-h-[calc(100vh-4rem)] w-full max-w-6xl px-4 py-8 pb-28 md:pb-12"
      }
    >
      {children}
    </main>
  );
}
