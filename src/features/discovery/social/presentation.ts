export function formatSocialEstimatedCost(
  value: { toString(): string } | number | string | null | undefined,
) {
  if (value === null || value === undefined) return "Custo indisponível";
  const amount = Number(value.toString());
  return Number.isFinite(amount) && amount > 0
    ? `custo estimado US$ ${value.toString()}`
    : "Custo indisponível";
}

export const socialImportSteps = [
  "Upload concluído",
  "Aguardando análise",
  "Analisando",
  "Validando resultado",
  "Pronto para revisão",
  "Drafts criados",
] as const;

export function socialImportProgress(status: string, hasCompletedRun: boolean) {
  if (status === "DRAFTS_CREATED") return 5;
  if (status === "READY_FOR_REVIEW" || status === "PARTIAL" || status === "EXTRACTED") return 4;
  if (status === "PROCESSING") return 2;
  if (status === "FAILED" && hasCompletedRun) return 3;
  return 1;
}

export function socialImportStatusLabel(status: string) {
  const labels: Record<string, string> = {
    UPLOADED: "Aguardando análise",
    PROCESSING: "Analisando",
    EXTRACTED: "Resultado extraído",
    PARTIAL: "Revisão necessária",
    READY_FOR_REVIEW: "Pronto para revisão",
    DRAFTS_CREATED: "Drafts criados",
    FAILED: "Falha na análise",
    DISCARDED: "Importação descartada",
  };
  return labels[status] ?? status;
}
