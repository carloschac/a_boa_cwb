export const VENUE_MATCH_WEIGHTS = {
  tags: 40,
  category: 30,
  neighborhood: 20,
  priceLevel: 10,
} as const;

export interface VenueMatchInput {
  id: string;
  categoryId: string | null;
  neighborhoodId: string;
  priceLevel: number | null;
  tags: Array<{ tagId: string; name: string }>;
}

export interface PreferenceMatchInput {
  categoryIds: string[];
  tagIds: string[];
  neighborhoodIds: string[];
  priceLevels: number[];
}

export interface VenueMatchResult {
  score: number;
  reasons: string[];
  matchingTags: string[];
}

export function calculateVenueMatchScore(
  venue: VenueMatchInput,
  preferences: PreferenceMatchInput,
): VenueMatchResult {
  const selectedDimensions = [
    preferences.tagIds.length > 0,
    preferences.categoryIds.length > 0,
    preferences.neighborhoodIds.length > 0,
    preferences.priceLevels.length > 0,
  ];
  if (!selectedDimensions.some(Boolean)) {
    return {
      score: 0,
      reasons: ["Complete suas preferências para receber combinações melhores"],
      matchingTags: [],
    };
  }

  const matchingTags = venue.tags
    .filter(({ tagId }) => preferences.tagIds.includes(tagId))
    .map(({ name }) => name)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  let score = 0;
  const reasons: string[] = [];

  if (preferences.tagIds.length) {
    const ratio = matchingTags.length / preferences.tagIds.length;
    score += VENUE_MATCH_WEIGHTS.tags * Math.min(1, ratio);
    if (matchingTags.length)
      reasons.push(`Combina com ${matchingTags.slice(0, 2).join(" e ")}`);
  }
  if (
    venue.categoryId &&
    preferences.categoryIds.includes(venue.categoryId)
  ) {
    score += VENUE_MATCH_WEIGHTS.category;
    reasons.push("Categoria entre as suas preferidas");
  }
  if (preferences.neighborhoodIds.includes(venue.neighborhoodId)) {
    score += VENUE_MATCH_WEIGHTS.neighborhood;
    reasons.push("Está em um bairro que você selecionou");
  }
  if (
    venue.priceLevel !== null &&
    preferences.priceLevels.includes(venue.priceLevel)
  ) {
    score += VENUE_MATCH_WEIGHTS.priceLevel;
    reasons.push("Faixa de preço compatível");
  }

  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons, matchingTags };
}

export function compareVenueMatches(
  a: { id: string; score: number; name: string },
  b: { id: string; score: number; name: string },
) {
  return b.score - a.score || a.name.localeCompare(b.name, "pt-BR") || a.id.localeCompare(b.id);
}
