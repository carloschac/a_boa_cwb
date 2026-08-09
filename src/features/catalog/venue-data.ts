import type { VenueInput } from "./validation";

export function buildVenueData(input: VenueInput) {
  return {
    name: input.name,
    slug: input.slug,
    description: input.description ?? null,
    cityId: input.cityId,
    neighborhoodId: input.neighborhoodId,
    categoryId: input.categoryId ?? null,
    brandId: input.brandId ?? null,
    branchName: input.branchName ?? null,
    addressLine: input.addressLine,
    postalCode: input.postalCode ?? null,
    externalUrl: input.externalUrl ?? null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    priceLevel: input.priceLevel ?? null,
    status: input.status,
    publishedAt: input.status === "PUBLISHED" ? new Date() : null,
    tags: input.tags,
  };
}
