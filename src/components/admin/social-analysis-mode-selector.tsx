"use client";

import { useEffect, useMemo, useState } from "react";
import { selectSocialModel, type SocialAnalysisMode } from "@/features/discovery/social/routing";

export function SocialAnalysisModeSelector({ defaultMode = "AUTO", defaultExpectedEventCount = null, initialText = "", compact = false }: { defaultMode?: SocialAnalysisMode; defaultExpectedEventCount?: number | null; initialText?: string; compact?: boolean }) {
  const [mode, setMode] = useState<SocialAnalysisMode>(defaultMode);
  const [expectedEventCount, setExpectedEventCount] = useState(defaultExpectedEventCount ? String(defaultExpectedEventCount) : "");
  const [caption, setCaption] = useState(initialText);
  useEffect(() => {
    const textarea = document.querySelector<HTMLTextAreaElement>('textarea[name="caption"]');
    if (!textarea) return;
    const update = () => setCaption(textarea.value);
    update();
    textarea.addEventListener("input", update);
    return () => textarea.removeEventListener("input", update);
  }, []);
  const decision = useMemo(() => selectSocialModel({
    mode,
    expectedEventCount: expectedEventCount ? Number(expectedEventCount) : null,
    texts: [caption],
  }), [mode, expectedEventCount, caption]);
  return (
    <div className={compact ? "grid gap-3 sm:grid-cols-2" : "grid gap-3 rounded-xl border border-neutral-800 p-4 sm:col-span-2 sm:grid-cols-2"}>
      <label className="grid gap-2 text-sm font-medium">
        <span>Tipo de conteúdo</span>
        <select className="h-10 rounded-md border border-neutral-700 bg-neutral-950 px-3" name="analysisMode" value={mode} onChange={(event) => setMode(event.target.value as SocialAnalysisMode)}>
          <option value="AUTO">Detecção automática</option>
          <option value="SINGLE_EVENT">Evento único</option>
          <option value="MULTI_EVENT_SCHEDULE">Agenda com múltiplos eventos</option>
        </select>
      </label>
      {!compact && <label className="grid gap-2 text-sm font-medium">
        <span>Quantidade esperada de eventos (opcional)</span>
        <input className="h-10 rounded-md border border-neutral-700 bg-neutral-950 px-3" min={1} max={50} name="expectedEventCount" type="number" value={expectedEventCount} onChange={(event) => setExpectedEventCount(event.target.value)} />
      </label>}
      <div className="rounded-lg border border-orange-900/60 bg-orange-950/30 p-3 text-sm sm:col-span-2" role="status">
        <p><strong>Modelo previsto:</strong> {decision.tier === "HAIKU" ? "Claude Haiku 4.5" : "Claude Sonnet"}</p>
        <p className="mt-1 text-neutral-400">{decision.reason}</p>
        <p className="mt-1 text-neutral-400">Será realizada no máximo uma chamada. O resultado permanecerá como rascunho para revisão administrativa.</p>
      </div>
    </div>
  );
}
