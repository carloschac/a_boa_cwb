"use client";
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { reprocessSocialCarouselWithSonnet } from "@/features/discovery/social/admin-actions";
export function SonnetReprocessControl({ importId }: { importId: string }) {
  const [confirming, setConfirming] = useState(false); const submitting = useRef(false);
  async function submitOnce(formData: FormData) { if (submitting.current) return; submitting.current = true; try { await reprocessSocialCarouselWithSonnet(formData); } finally { submitting.current = false; } }
  if (!confirming) return <button className="rounded-lg border border-amber-500 px-4 py-2 text-amber-200" type="button" onClick={() => setConfirming(true)}>Reprocessar com Sonnet</button>;
  return <div className="rounded-xl border border-amber-600/70 bg-amber-950/40 p-4 text-sm" role="alertdialog" aria-label="Confirmar reprocessamento com Sonnet"><p><strong>Confirmar nova chamada ao Claude Sonnet?</strong></p><p className="mt-1 text-amber-100/80">Esta ação realizará uma nova chamada, sem publicação automática, e substituirá a análise editorial anterior somente após sucesso.</p><form action={submitOnce} className="mt-3 flex flex-wrap gap-2"><input name="importId" type="hidden" value={importId} /><input name="confirmation" type="hidden" value="SONNET" /><ReprocessSubmit /><button className="rounded border border-neutral-600 px-3 py-2" type="button" onClick={() => setConfirming(false)}>Cancelar</button></form></div>;
}
function ReprocessSubmit() { const { pending } = useFormStatus(); return <button className="rounded bg-amber-500 px-3 py-2 font-medium text-neutral-950 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={pending}>{pending ? "Reprocessando..." : "Confirmar chamada Sonnet"}</button>; }
