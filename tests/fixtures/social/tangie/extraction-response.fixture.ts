import type { SocialCarouselExtractionResult } from "../../../../src/features/discovery/social/contracts";

function field<T>(input: {
  value: T | null;
  status?: "CONFIRMED" | "INFERRED" | "INFERRED_FROM_EXPLICIT_RULE" | "AMBIGUOUS" | "CONFLICTED" | "NOT_FOUND";
  confidence?: number;
  slides?: number[];
  evidence?: string | null;
  note?: string | null;
}) {
  return {
    value: input.value,
    status: input.status ?? (input.value === null ? "NOT_FOUND" as const : "CONFIRMED" as const),
    confidence: input.confidence ?? (input.value === null ? 0 : 100),
    slideIndexes: input.slides ?? (input.value === null ? [] : [1]),
    evidence: input.evidence ?? (input.value === null ? null : String(input.value)),
    ...(input.note === undefined ? {} : { note: input.note }),
  };
}

function weeklyEvent(input: {
  id: string;
  title: string;
  date: string;
  start: string;
  end: string;
  performers: string[];
  genres: string[];
  minimumPrice: number | null;
  maximumPrice: number | null;
}): SocialCarouselExtractionResult["events"][number] {
  return {
    temporaryId: input.id,
    title: field({ value: input.title, slides: [0], evidence: input.title }),
    venueName: field({ value: "Tangie Under Club", slides: [0], evidence: "TANGIE UNDER CLUB" }),
    address: field<string>({ value: null }),
    eventDate: field({ value: input.date, slides: [0], evidence: input.date.slice(0, 5) }),
    startTime: field({ value: input.start, slides: [0], evidence: input.start }),
    lastEntryTime: field<string>({ value: null }),
    endTime: field({ value: input.end, slides: [0], evidence: input.end }),
    ageRestriction: field<number>({ value: null }),
    minimumPrice: field({ value: input.minimumPrice, slides: input.minimumPrice === null ? [] : [0], evidence: input.minimumPrice === null ? null : String(input.minimumPrice) }),
    maximumPrice: field({ value: input.maximumPrice, slides: input.maximumPrice === null ? [] : [0], evidence: input.maximumPrice === null ? null : String(input.maximumPrice) }),
    currency: field<string>({ value: null, status: input.minimumPrice === null ? "NOT_FOUND" : "AMBIGUOUS", confidence: input.minimumPrice === null ? 0 : 30, slides: input.minimumPrice === null ? [] : [0], evidence: input.minimumPrice === null ? null : "Símbolo $ sem moeda explícita" }),
    isFree: field({ value: input.minimumPrice === null ? null : false, slides: input.minimumPrice === null ? [] : [0], evidence: input.minimumPrice === null ? null : "Valores de entrada visíveis" }),
    hasOpenBar: field<boolean>({ value: null }),
    openBarDescription: field<string>({ value: null }),
    ticketPlatform: field<string>({ value: null }),
    ticketUrl: field<string>({ value: null }),
    ticketReference: field<string>({ value: null }),
    performers: field({ value: input.performers, slides: [0], evidence: input.performers.join(" + ") }),
    genres: field({ value: input.genres, slides: [0], evidence: input.genres.join(", ") }),
    priceTiers: field<Array<{ label: string | null; amount: number }>>({ value: null }),
    coverSlideIndex: null,
    warnings: ["Somente dados visíveis na agenda semanal"],
  };
}

export const tangieExtractionResponseFixture: SocialCarouselExtractionResult = {
  slides: [
    {
      index: 0,
      type: "WEEKLY_SCHEDULE",
      confidence: 100,
      rawText: "Agenda semanal de 06.08 a 09.08; Tangie Under Club; agosto/2026",
      warnings: ["Este arquivo corresponde ao slide original 2"],
    },
    {
      index: 1,
      type: "EVENT_DETAIL",
      confidence: 100,
      rawText: "Mete Fixa #68; quinta 06.ago; 20h>03h; Pré Mad in Brazza; RGL + Sant + GNV; double chopp até 22h; Rua Trajano Reis 351 CWB; Shotgun",
      warnings: ["Este arquivo corresponde ao slide original 3"],
    },
  ],
  events: [{
    temporaryId: "tangie-2026-08-06-mete-fixa",
    title: field({ value: "Mete Fixa", evidence: "METE FIXA" }),
    venueName: field({ value: "Tangie Under Club", evidence: "tangie under club apresenta" }),
    address: field({ value: "Rua Trajano Reis, 351, Curitiba", evidence: "RUA TRAJANO REIS 351 CWB" }),
    eventDate: field({ value: "06/08/2026", evidence: "QUINTA 06.AGO" }),
    startTime: field({ value: "20h", evidence: "20H>03H" }),
    lastEntryTime: field<string>({ value: null }),
    endTime: field({ value: "03h", evidence: "20H>03H" }),
    ageRestriction: field<number>({ value: null }),
    minimumPrice: field<number>({ value: null }),
    maximumPrice: field<number>({ value: null }),
    currency: field<string>({ value: null }),
    isFree: field<boolean>({ value: null }),
    hasOpenBar: field<boolean>({ value: null }),
    openBarDescription: field<string>({ value: null }),
    ticketPlatform: field({ value: "Shotgun", evidence: "Logotipo Shotgun visível" }),
    ticketUrl: field<string>({ value: null }),
    ticketReference: field({ value: "@_METEFIXAA", evidence: "ENTRADA VIA @_METEFIXAA" }),
    performers: field({ value: ["Pré Mad in Brazza", "RGL", "Sant", "GNV"], evidence: "PRÉ MAD IN BRAZZA; RGL + SANT + GNV" }),
    genres: field({ value: ["trap", "funk", "rap"], evidence: "trap, funk e rap" }),
    priceTiers: field<Array<{ label: string | null; amount: number }>>({ value: null }),
    coverSlideIndex: 1,
    warnings: ["Promoção de double chopp até 22h não permite concluir se há open bar"],
  },
  weeklyEvent({ id: "tangie-2026-08-07-weekly", title: "Giro dos Artistas", date: "07/08/2026", start: "20h", end: "03h", performers: ["Baile do Limba", "Babs", "Micha", "DJ Carlozs", "DJ Lukinhas"], genres: ["funk", "dancehall", "muito bololo"], minimumPrice: 10, maximumPrice: 15 }),
  weeklyEvent({ id: "tangie-2026-08-08-weekly", title: "Tangie Mandela", date: "08/08/2026", start: "20h", end: "03h", performers: ["Shok", "Krisk 4", "Brincker", "Magna"], genres: ["funk", "mandelão"], minimumPrice: 10, maximumPrice: 15 }),
  weeklyEvent({ id: "tangie-2026-08-09-weekly", title: "BAILE DO LULA E AS DILMETES", date: "09/08/2026", start: "18h", end: "00h", performers: ["Babi Oeiras", "Gabi", "Kikis", "Manzana", "Mitay", "Sereia Bloom"], genres: [], minimumPrice: 13, maximumPrice: 13 }),
  ],
  generalInformation: {
    venueName: "Tangie Under Club",
    promotion: "Double chopp até 22h",
    originalSlideNumbers: "agenda=2; detalhe=3; logo=1 não enviado",
    visualObservedTitle: "BAILE DO LULA E AS DILMETES",
    editorialKnownTitle: null,
  },
  warnings: ["A idade mínima não está visível no slide detalhado"],
};
