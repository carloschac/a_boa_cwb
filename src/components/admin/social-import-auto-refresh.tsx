"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function SocialImportAutoRefresh({ active, intervalMs = 1500 }: { active: boolean; intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => router.refresh(), intervalMs);
    return () => window.clearInterval(timer);
  }, [active, intervalMs, router]);
  if (!active) return null;
  return <p aria-live="polite" className="text-xs text-neutral-400">Atualização automática ativa</p>;
}
