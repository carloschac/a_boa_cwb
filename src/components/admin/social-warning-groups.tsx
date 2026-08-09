import type { SocialEditorialWarning, SocialWarningSeverity } from "@/features/discovery/social/editorial-validation";

const order: SocialWarningSeverity[] = ["CRITICAL", "REVIEW", "INFO"];
const labels: Record<SocialWarningSeverity, string> = { CRITICAL: "Críticos", REVIEW: "Revisão necessária", INFO: "Informativos" };
const colors: Record<SocialWarningSeverity, string> = { CRITICAL: "border-red-900/70 text-red-300", REVIEW: "border-amber-900/70 text-amber-300", INFO: "border-neutral-800 text-neutral-400" };

export function SocialWarningGroups({ warnings }: { warnings: SocialEditorialWarning[] }) {
  if (!warnings.length) return null;
  return <div className="mt-4 grid gap-3" aria-label="Alertas editoriais">{order.map((severity) => {
    const items = warnings.filter((warning) => warning.severity === severity);
    if (!items.length) return null;
    return <section className={`rounded-lg border p-3 ${colors[severity]}`} key={severity}><h3 className="font-semibold">{labels[severity]} ({items.length})</h3><ul className="mt-2 grid gap-2 text-sm">{items.map((warning, index) => <li className="break-words" key={`${warning.code}-${warning.eventId ?? "general"}-${index}`}><strong>{warning.code}:</strong> {warning.message}</li>)}</ul></section>;
  })}</div>;
}
