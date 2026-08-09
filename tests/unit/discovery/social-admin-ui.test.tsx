// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SocialAnalysisModeSelector } from "@/components/admin/social-analysis-mode-selector";
import { SocialDebugPanel } from "@/components/admin/social-debug-panel";
import { SocialImportProgress } from "@/components/admin/social-import-progress";
import { SocialWarningGroups } from "@/components/admin/social-warning-groups";
import { TestEnvironmentBanner } from "@/components/admin/test-environment-banner";
import type { SocialEditorialWarning } from "@/features/discovery/social/editorial-validation";
import { formatSocialEstimatedCost } from "@/features/discovery/social/presentation";

vi.mock("@/features/discovery/social/admin-actions", () => ({ reprocessSocialCarouselWithSonnet: vi.fn() }));
afterEach(cleanup);

describe("social ingestion admin UI", () => {
  it("renders Portuguese text as UTF-8", () => {
    render(<TestEnvironmentBanner />);
    expect(screen.getByRole("status")).toHaveTextContent("nenhum dado desta sessão pertence ao catálogo principal");
  });

  it("updates the predicted model without a reload", () => {
    render(<SocialAnalysisModeSelector />);
    fireEvent.change(screen.getByLabelText("Tipo de conteúdo"), { target: { value: "SINGLE_EVENT" } });
    expect(screen.getByRole("status")).toHaveTextContent("Claude Haiku 4.5");
    fireEvent.change(screen.getByLabelText("Tipo de conteúdo"), { target: { value: "MULTI_EVENT_SCHEDULE" } });
    expect(screen.getByRole("status")).toHaveTextContent("Claude Sonnet");
  });

  it("groups warnings and exposes the current progress step", () => {
    const warnings: SocialEditorialWarning[] = [
      { severity: "CRITICAL", code: "MISSING_END", eventId: "1", field: "endTime", message: "Encerramento ausente" },
      { severity: "REVIEW", code: "AGE", eventId: "1", field: "age", message: "Idade requer revisão" },
    ];
    render(<><SocialImportProgress currentStep={4} /><SocialWarningGroups warnings={warnings} /></>);
    expect(screen.getByText("Pronto para revisão").closest("li")).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("heading", { name: "Críticos (1)" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Revisão necessária (1)" })).toBeVisible();
  });

  it("copies the single sanitized debug block", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<SocialDebugPanel debugText={'{"status":"READY_FOR_REVIEW"}'} />);
    fireEvent.click(screen.getByRole("button", { name: "Exibir dados de debug" }));
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByLabelText("JSON de debug")).toHaveValue('{"status":"READY_FOR_REVIEW"}');
    fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
    expect(writeText).toHaveBeenCalledOnce();
    expect(await screen.findByText("Debug copiado.")).toBeVisible();
  });

  it("never presents unknown or zero pricing as a real cost", () => {
    expect(formatSocialEstimatedCost(null)).toBe("Custo indisponível");
    expect(formatSocialEstimatedCost(0)).toBe("Custo indisponível");
    expect(formatSocialEstimatedCost("0.0123")).toBe("custo estimado US$ 0.0123");
  });
});
