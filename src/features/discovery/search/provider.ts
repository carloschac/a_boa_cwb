import type { SearchOptions, SearchResult, WebSearchProvider } from "../domain/types";

export class UnavailableWebSearchProvider implements WebSearchProvider {
  readonly name = "unavailable";
  isAvailable() { return false; }
  async search(query: string, options?: SearchOptions): Promise<SearchResult[]> {
    void query;
    void options;
    return [];
  }
}

export function buildVenueSearchQueries(input: {
  name: string;
  brandName?: string | null;
  branchName?: string | null;
  aliases?: string[];
  address?: string;
  officialDomain?: string | null;
  now?: Date;
}): string[] {
  const now = input.now ?? new Date();
  const current = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }).format(now);
  const nextDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const next = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }).format(nextDate);
  const names = [...new Set([input.name, input.brandName, ...(input.aliases ?? [])].filter(Boolean))] as string[];
  const queries = names.flatMap((name) => [
    `"${name}" Curitiba agenda ${current}`,
    `"${name}" Curitiba agenda ${next}`,
    `"${name}" Curitiba evento programação show festa ingressos`,
  ]);
  if (input.officialDomain) queries.push(`site:${input.officialDomain} agenda evento programação`);
  return [...new Set(queries)];
}
