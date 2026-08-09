// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { reprocess } = vi.hoisted(() => ({ reprocess: vi.fn() }));
vi.mock("@/features/discovery/social/admin-actions", () => ({
  reprocessSocialCarouselWithSonnet: reprocess,
}));

import { SonnetReprocessControl } from "@/components/admin/sonnet-reprocess-control";
afterEach(cleanup);

describe("Sonnet reprocessing control", () => {
  beforeEach(() => reprocess.mockClear());

  it("does not call Sonnet while rendering or opening the confirmation", () => {
    render(<SonnetReprocessControl importId="import-1" />);
    expect(reprocess).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Reprocessar com Sonnet" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("nova chamada ao Claude Sonnet");
    expect(reprocess).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Confirmar chamada Sonnet" })).toBeEnabled();
  });

  it("can cancel without submitting", () => {
    render(<SonnetReprocessControl importId="import-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Reprocessar com Sonnet" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(reprocess).not.toHaveBeenCalled();
  });

  it("allows at most one submission while a request is pending", () => {
    reprocess.mockResolvedValue(undefined);
    render(<SonnetReprocessControl importId="import-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Reprocessar com Sonnet" }));
    const submit = screen.getByRole("button", { name: "Confirmar chamada Sonnet" });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(reprocess).toHaveBeenCalledTimes(1);
  });
});
