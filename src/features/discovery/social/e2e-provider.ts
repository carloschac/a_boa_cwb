import type {
  SocialCarouselExtractionProvider,
  SocialCarouselExtractionResult,
  SocialExtractedEvent,
} from "./contracts";
import type { SocialModelTier } from "./routing";

function field<T>(
  value: T | null,
  confidence = value === null ? 0 : 100,
  evidence = value === null ? null : String(value),
  status: "CONFIRMED" | "INFERRED" | "NOT_FOUND" = value === null ? "NOT_FOUND" : "CONFIRMED",
) {
  return {
    value,
    status,
    confidence,
    slideIndexes: value === null ? [] : [0],
    evidence,
  };
}

function event(index: number, overrides: Partial<SocialExtractedEvent> = {}): SocialExtractedEvent {
  const day = String(index + 6).padStart(2, "0");
  const detailed = index === 0;
  const titles = ["Mete Fixa", "Giro dos Artistas", "Tangie Mandela", "Baile do Lula e as Dilmetes"];
  const title = titles[index] ?? `Evento ${day}`;
  const startsAt = index === 3 ? "18h" : "20h";
  const endsAt = index === 3 ? "00h" : "03h";
  return {
    temporaryId: `e2e-${day}`,
    title: field(title),
    venueName: field("Tangie Under Club"),
    address: field("Rua Trajano Reis, 351, Curitiba"),
    eventDate: field(`${day}/08/2026`),
    startTime: field(startsAt, 100, `${title}: ${startsAt}`),
    lastEntryTime: field<string>(null),
    endTime: field(endsAt, 100, `${title}: ${endsAt}`),
    ageRestriction: detailed ? field<number>(null) : field(18),
    minimumPrice: detailed ? field<number>(null) : field(20),
    maximumPrice: detailed ? field<number>(null) : field(20),
    currency: field<string>(null),
    isFree: detailed ? field<boolean>(null) : field(false),
    hasOpenBar: field<boolean>(null),
    openBarDescription: field<string>(null),
    ticketPlatform: detailed ? field("Shotgun") : field<string>(null),
    ticketUrl: field<string>(null),
    ticketReference: detailed ? field("@_METEFIXAA") : field<string>(null),
    performers: field(detailed ? ["Pré Mad in Brazza", "RGL", "Sant", "GNV"] : []),
    genres: field(detailed ? ["trap", "funk", "rap"] : []),
    priceTiers: field<Array<{ label: string | null; amount: number }>>(null),
    coverSlideIndex: detailed ? 1 : null,
    warnings: detailed ? ["Double chopp até 22h não caracteriza open bar"] : [],
    ...overrides,
  };
}

export function createE2ESocialCarouselProvider(tier: SocialModelTier = "SONNET"): SocialCarouselExtractionProvider {
  if (process.env.E2E_TEST_MODE !== "1") {
    throw new Error("Provider mock disponível somente em E2E isolado");
  }
  return {
    name: "MOCK",
    async extract(input) {
      if (input.caption?.includes("QA_SLOW_ANALYSIS")) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      if (input.caption?.includes("QA_CRITICAL_REPLAY")) {
        return response({
          slides: [{ index: 0, type: "EVENT_DETAIL", confidence: 99, rawText: "Mete Fixa 06/08 20h 03h; ingressos no perfil", warnings: [] }],
          events: [event(0, {
            ticketUrl: field("@_METEFIXAA", 95, "ingressos no perfil @_METEFIXAA"),
          })],
          generalInformation: { promotion: "Double chopp até 22h" },
          warnings: [],
        }, tier);
      }
      const events = input.caption?.includes("QA_SINGLE_VALID")
        ? [event(0)]
        : input.caption?.includes("QA_REVIEW_ONLY")
          ? [event(0, {
            startTime: field("20h", 80, "Mete Fixa: 20h", "INFERRED"),
            warnings: ["Horário requer revisão editorial"],
          })]
          : [0, 1, 2, 3].map((index) => event(index));
      return {
        ...response({
          slides: events.length === 1
            ? [{ index: 0, type: "EVENT_DETAIL" as const, confidence: 99, rawText: "Mete Fixa 06/08 20h 03h", warnings: [] }]
            : [
              { index: 0, type: "WEEKLY_SCHEDULE" as const, confidence: 99, rawText: "06/08 07/08 08/08 09/08", warnings: [] },
              { index: 1, type: "EVENT_DETAIL" as const, confidence: 99, rawText: "Mete Fixa 06/08 20h 03h; double chopp até 22h; Shotgun", warnings: [] },
            ],
          events,
          generalInformation: { promotion: "Double chopp até 22h" },
          warnings: [],
        }, tier),
      };
    },
  };
}

function response(result: SocialCarouselExtractionResult, tier: SocialModelTier, compactResult?: unknown) {
  return {
        model: tier === "HAIKU" ? "e2e-haiku-4.5-mock" : "e2e-sonnet-mock",
        effort: "none",
        result,
        ...(compactResult === undefined ? {} : { compactResult }),
        usage: {
          inputTokens: 100, outputTokens: 100, cacheReadTokens: 0,
          cacheCreationTokens: 0, stopReason: "end_turn", requestId: "e2e",
          durationMs: 5, estimatedCostUsd: null,
        },
      };
}
