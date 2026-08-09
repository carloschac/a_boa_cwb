import { describe, expect, it } from "vitest";
import {
  buildEventWhere,
  buildVenueWhere,
  isPublicEventAvailable,
  publicEventWhere,
} from "@/features/catalog/public-queries";
import { parsePublicFilters } from "@/features/catalog/public-filters";

describe("public catalog filtering", () => {
  it("centralizes published and active event visibility", () => {
    const now = new Date("2026-07-21T12:00:00Z");
    expect(publicEventWhere(now)).toMatchObject({
      status: "PUBLISHED",
      venue: { status: "PUBLISHED" },
    });
    expect(
      isPublicEventAvailable(
        { status: "PUBLISHED", startAt: now, endAt: null },
        now,
      ),
    ).toBe(true);
    expect(
      isPublicEventAvailable(
        { status: "CANCELLED", startAt: now, endAt: null },
        now,
      ),
    ).toBe(false);
  });

  it("combines text, neighborhood, category, tag and free filters", () => {
    const filters = parsePublicFilters({
      q: "música",
      neighborhood: "centro",
      category: "bares",
      tags: ["rock", "ao-vivo"],
      free: "true",
    });
    const where = buildEventWhere(filters, new Date("2026-07-21T12:00:00Z"));
    expect(where.AND).toHaveLength(6);
  });

  it("never removes the published venue restriction", () => {
    const where = buildVenueWhere(parsePublicFilters({ q: "café" }));
    expect(where.AND).toEqual(
      expect.arrayContaining([{ status: "PUBLISHED" }]),
    );
  });

  it("searches venues and events by brand name", () => {
    const filters = parsePublicFilters({ q: "Janela" });
    const venueWhere = buildVenueWhere(filters);
    const eventWhere = buildEventWhere(
      filters,
      new Date("2026-07-21T12:00:00Z"),
    );
    expect(JSON.stringify(venueWhere)).toContain('"brand"');
    expect(JSON.stringify(eventWhere)).toContain('"brand"');
    expect(JSON.stringify(venueWhere)).toContain("Janela");
  });
});
