import { describe, expect, it } from "vitest";
import { buildVenueData } from "@/features/catalog/venue-data";
import { venueSchema } from "@/features/catalog/validation";

const base = {
  name: "Casa Ficticia",
  slug: "casa-ficticia",
  cityId: "city-1",
  neighborhoodId: "neighborhood-1",
  addressLine: "Rua de Teste, 10",
  status: "DRAFT" as const,
  tags: [{ tagId: "tag-1", weight: 80 }],
};

describe("venue creation and editing data", () => {
  it("validates creation and preserves weighted tags", () => {
    const data = buildVenueData(venueSchema.parse(base));
    expect(data).toMatchObject({ slug: "casa-ficticia", status: "DRAFT" });
    expect(data.tags).toEqual([{ tagId: "tag-1", weight: 80 }]);
  });

  it("supports an independent venue or a branded branch", () => {
    expect(buildVenueData(venueSchema.parse(base))).toMatchObject({
      brandId: null,
      branchName: null,
    });
    expect(
      buildVenueData(
        venueSchema.parse({
          ...base,
          brandId: "brand-1",
          branchName: "Prudente",
        }),
      ),
    ).toMatchObject({ brandId: "brand-1", branchName: "Prudente" });
  });

  it("builds an edited published venue", () => {
    const data = buildVenueData(
      venueSchema.parse({
        ...base,
        name: "Casa Ficticia Atualizada",
        status: "PUBLISHED",
      }),
    );
    expect(data.name).toBe("Casa Ficticia Atualizada");
    expect(data.publishedAt).toBeInstanceOf(Date);
  });

  it("rejects tag weights outside 1 to 100", () => {
    expect(() =>
      venueSchema.parse({ ...base, tags: [{ tagId: "tag-1", weight: 101 }] }),
    ).toThrow();
  });
});
