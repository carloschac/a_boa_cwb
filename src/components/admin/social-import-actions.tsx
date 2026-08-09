"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { SocialAnalysisModeSelector } from "./social-analysis-mode-selector";
import { analyzeSocialCarousel, createSocialImportDrafts } from "@/features/discovery/social/admin-actions";
import type { SocialAnalysisMode } from "@/features/discovery/social/routing";

export function SocialAnalyzeControl({ importId, defaultMode, expectedEventCount, initialText, reprocess = false }: { importId: string; defaultMode: SocialAnalysisMode; expectedEventCount: number | null; initialText: string; reprocess?: boolean }) {
  const submitting = useRef(false);
  async function submitOnce(formData: FormData) { if (submitting.current) return; submitting.current = true; try { await analyzeSocialCarousel(formData); } finally { submitting.current = false; } }
  return <form action={submitOnce} className={reprocess ? "" : "grid gap-3"}>
    <input name="importId" type="hidden" value={importId} />
    {reprocess ? <input name="confirmation" type="hidden" value="CONFIRMAR" /> : <SocialAnalysisModeSelector compact defaultMode={defaultMode} defaultExpectedEventCount={expectedEventCount} initialText={initialText} />}
    <AnalysisSubmit reprocess={reprocess} />
  </form>;
}

function AnalysisSubmit({ reprocess }: { reprocess: boolean }) {
  const { pending } = useFormStatus();
  return <button aria-disabled={pending} className={reprocess ? secondaryButton : primaryButton} disabled={pending} type="submit">{pending ? "Analisando..." : reprocess ? "Reprocessar" : "Iniciar análise"}</button>;
}

export function SocialCreateDraftsControl({ importId }: { importId: string }) {
  return <form action={createSocialImportDrafts}><input name="importId" type="hidden" value={importId} /><DraftSubmit /></form>;
}

function DraftSubmit() {
  const { pending } = useFormStatus();
  return <button className={primaryButton} disabled={pending} type="submit">{pending ? "Criando drafts..." : "Criar drafts"}</button>;
}

const primaryButton = "rounded-lg bg-orange-500 px-4 py-2 font-medium text-neutral-950 transition hover:-translate-y-0.5 hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0";
const secondaryButton = "rounded-lg border border-neutral-700 px-4 py-2 transition hover:border-neutral-500 hover:bg-neutral-900 focus-visible:ring-2 focus-visible:ring-orange-400 disabled:cursor-not-allowed disabled:opacity-60";
