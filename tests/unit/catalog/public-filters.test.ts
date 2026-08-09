import { describe, expect, it } from "vitest";
import {
  getDateRange,
  parsePublicFilters,
} from "@/features/catalog/public-filters";
describe("public URL filters", () => {
  it("parses repeated tags and clamps unsafe pagination", () => {
    const value = parsePublicFilters({
      tags: ["rock", "jazz,pop"],
      page: "-2",
      pageSize: "999",
    });
    expect(value.tags).toEqual(["rock", "jazz", "pop"]);
    expect(value.page).toBe(1);
    expect(value.pageSize).toBe(48);
  });
  it("builds today in America/Sao_Paulo", () => {
    const range = getDateRange(
      "today",
      undefined,
      new Date("2026-07-21T02:00:00Z"),
    );
    expect(range?.start.toISOString()).toBe("2026-07-20T03:00:00.000Z");
  });
});
