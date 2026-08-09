// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SocialAnalyzeControl } from "@/components/admin/social-import-actions";
import { SocialImportAutoRefresh } from "@/components/admin/social-import-auto-refresh";

const refresh = vi.fn();
const analyze = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/features/discovery/social/admin-actions", () => ({ analyzeSocialCarousel: (data: FormData) => analyze(data), createSocialImportDrafts: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

describe("social import live state", () => {
  it("refreshes while processing and stops when inactive", () => {
    vi.useFakeTimers();
    const view = render(<SocialImportAutoRefresh active intervalMs={1000} />);
    act(() => vi.advanceTimersByTime(2100));
    expect(refresh).toHaveBeenCalledTimes(2);
    view.rerender(<SocialImportAutoRefresh active={false} intervalMs={1000} />);
    act(() => vi.advanceTimersByTime(2000));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("shows loading and prevents duplicate analysis submissions", async () => {
    let resolve!: () => void;
    analyze.mockImplementation(() => new Promise<void>((done) => { resolve = done; }));
    render(<SocialAnalyzeControl importId="import-1" defaultMode="SINGLE_EVENT" expectedEventCount={1} initialText="Evento" />);
    const button = screen.getByRole("button", { name: "Iniciar análise" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByRole("button", { name: "Analisando..." })).toBeDisabled();
    expect(analyze).toHaveBeenCalledOnce();
    await act(async () => resolve());
  });
});
