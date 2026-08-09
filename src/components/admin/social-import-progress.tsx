import { socialImportSteps } from "@/features/discovery/social/presentation";

export function SocialImportProgress({ currentStep }: { currentStep: number }) {
  return <ol aria-label="Progresso da importação" className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
    {socialImportSteps.map((label, index) => {
      const complete = index < currentStep;
      const current = index === currentStep;
      return <li aria-current={current ? "step" : undefined} className={`flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2 text-sm ${current ? "border-orange-500 bg-orange-500/10 text-orange-200" : complete ? "border-emerald-700/70 bg-emerald-950/30 text-emerald-200" : "border-neutral-800 text-neutral-500"}`} key={label}>
        <span aria-hidden="true" className="font-mono text-xs">{complete ? "✓" : index + 1}</span><span>{label}</span>
      </li>;
    })}
  </ol>;
}
