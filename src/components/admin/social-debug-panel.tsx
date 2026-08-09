"use client";

import { useState } from "react";

export function SocialDebugPanel({ debugText }: { debugText: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  async function copyDebug() { await navigator.clipboard.writeText(debugText); setCopied(true); }
  return <div>
    <button className="rounded-lg border border-neutral-700 px-4 py-2 text-sm hover:border-neutral-500 focus-visible:ring-2 focus-visible:ring-orange-400" type="button" onClick={() => setOpen(true)}>Exibir dados de debug</button>
    {open && <div aria-label="Dados de debug da importação" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4" role="dialog">
      <section className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-xl border border-neutral-700 bg-neutral-950 p-4 shadow-2xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Dados de debug</h2><p className="text-xs text-neutral-400">Conteúdo sanitizado para diagnóstico local.</p></div><div className="flex gap-2"><button className="rounded bg-orange-500 px-3 py-2 text-sm font-medium text-neutral-950" type="button" onClick={copyDebug}>Copiar</button><button className="rounded border border-neutral-700 px-3 py-2 text-sm" type="button" onClick={() => setOpen(false)}>Fechar</button></div></div>
        {copied && <p className="mb-2 text-sm text-emerald-300" role="status">Debug copiado.</p>}
        <textarea aria-label="JSON de debug" className="min-h-0 flex-1 resize-none overflow-auto rounded-lg border border-neutral-800 bg-black p-3 font-mono text-xs text-neutral-200" readOnly value={debugText} />
      </section>
    </div>}
  </div>;
}
