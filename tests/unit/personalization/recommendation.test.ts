import { describe, expect, it } from "vitest";
import {
  calculateVenueMatchScore,
  compareVenueMatches,
  VENUE_MATCH_WEIGHTS,
} from "@/features/personalization/recommendation";

const venue = {
  id: "venue-1",
  categoryId: "cat-bar",
  neighborhoodId: "bairro-centro",
  priceLevel: 2,
  tags: [
    { tagId: "tag-musica", name: "Música ao vivo" },
    { tagId: "tag-pet", name: "Pet friendly" },
  ],
};

describe("calculateVenueMatchScore", () => {
  it("explica perfil vazio sem inventar relevância", () => {
    expect(
      calculateVenueMatchScore(venue, {
        categoryIds: [],
        tagIds: [],
        neighborhoodIds: [],
        priceLevels: [],
      }),
    ).toEqual({
      score: 0,
      reasons: ["Complete suas preferências para receber combinações melhores"],
      matchingTags: [],
    });
  });

  it("aceita onboarding parcial", () => {
    const result = calculateVenueMatchScore(venue, {
      categoryIds: [],
      tagIds: ["tag-musica"],
      neighborhoodIds: [],
      priceLevels: [],
    });
    expect(result.score).toBe(VENUE_MATCH_WEIGHTS.tags);
    expect(result.matchingTags).toEqual(["Música ao vivo"]);
  });

  it("calcula perfil completo entre zero e cem", () => {
    const result = calculateVenueMatchScore(venue, {
      categoryIds: ["cat-bar"],
      tagIds: ["tag-musica"],
      neighborhoodIds: ["bairro-centro"],
      priceLevels: [2],
    });
    expect(result.score).toBe(100);
    expect(result.reasons).toHaveLength(4);
  });

  it("resolve empate por nome e id de forma estável", () => {
    expect(
      [
        { id: "2", name: "Zulu", score: 50 },
        { id: "1", name: "Alpha", score: 50 },
      ].sort(compareVenueMatches).map(({ id }) => id),
    ).toEqual(["1", "2"]);
  });
});
