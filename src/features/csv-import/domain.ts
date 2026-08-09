import { createHash } from "node:crypto";
import Papa from "papaparse";
import { buildEventData, eventSchema } from "@/features/events/event-domain";

export const LEGACY_CSV_HEADERS = [
  "venue_slug",
  "title",
  "description",
  "start_date",
  "start_time",
  "end_date",
  "end_time",
  "timezone",
  "price_min",
  "price_max",
  "is_free",
  "external_url",
  "source_url",
  "tags",
] as const;
export const CSV_HEADERS = [
  "venue_slug",
  "title",
  "description",
  "start_date",
  "start_time",
  "last_entry_date",
  "last_entry_time",
  "end_date",
  "end_time",
  "timezone",
  "price_min",
  "price_max",
  "is_free",
  "has_open_bar",
  "open_bar_description",
  "open_bar_start_date",
  "open_bar_start_time",
  "open_bar_end_date",
  "open_bar_end_time",
  "external_url",
  "source_url",
  "tags",
] as const;
export const MAX_CSV_BYTES = 2 * 1024 * 1024;
export const MAX_CSV_ROWS = 1_000;
export type CsvPayload = Record<(typeof CSV_HEADERS)[number], string>;
export type VenueLookup = { id: string; slug: string; status: string };
export type TagLookup = { id: string; slug: string };

export function hashCsv(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function safeCsvText(value: unknown) {
  const text = String(value ?? "");
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function decimal(value: string, label: string, errors: string[]) {
  if (!value) return undefined;
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
    errors.push(`${label}: use decimal com ponto`);
    return undefined;
  }
  return Number(value);
}
function secureUrl(value: string, label: string, errors: string[]) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") throw new Error();
    return url.toString();
  } catch {
    errors.push(`${label}: somente URL HTTPS válida`);
    return undefined;
  }
}
function validTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number),
    date = new Date(Date.UTC(y!, m! - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m! - 1 &&
    date.getUTCDate() === d
  );
}
function validTime(value: string) {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, m] = value.split(":").map(Number);
  return h! >= 0 && h! <= 23 && m! >= 0 && m! <= 59;
}

export function parseCsvStructure(file: {
  name: string;
  type?: string;
  bytes: Uint8Array;
}) {
  const errors: string[] = [];
  if (!file.name.toLowerCase().endsWith(".csv"))
    errors.push("A extensão deve ser .csv");
  if (
    file.type &&
    !["text/csv", "application/csv", "application/vnd.ms-excel"].includes(
      file.type,
    )
  )
    errors.push("MIME type inválido");
  if (file.bytes.byteLength === 0) errors.push("Arquivo vazio");
  if (file.bytes.byteLength > MAX_CSV_BYTES)
    errors.push("Arquivo acima de 2 MB");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(file.bytes);
  if (text.includes("\0")) errors.push("Conteúdo binário não permitido");
  if (errors.length)
    return {
      errors,
      rows: [] as Array<{ rowNumber: number; payload: CsvPayload }>,
    };
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
  if (parsed.errors.length)
    errors.push(
      ...parsed.errors.map(
        (e) => `Linha ${(e.row ?? 0) + 1}: CSV malformado (${e.message})`,
      ),
    );
  const [headers, ...data] = parsed.data;
  if (!headers) return { errors: ["Arquivo vazio"], rows: [] };
  const normalized = headers.map((h) => h.replace(/^\uFEFF/, "").trim());
  if (new Set(normalized).size !== normalized.length)
    errors.push("Cabeçalho duplicado");
  const unknown = normalized.filter(
    (h) => !CSV_HEADERS.includes(h as (typeof CSV_HEADERS)[number]),
  );
  const missing = LEGACY_CSV_HEADERS.filter((h) => !normalized.includes(h));
  if (data.some((row) => row.length !== normalized.length))
    errors.push("Quantidade de colunas inconsistente");
  if (unknown.length) errors.push(`Coluna desconhecida: ${unknown.join(", ")}`);
  if (missing.length) errors.push(`Cabeçalho ausente: ${missing.join(", ")}`);
  if (data.length === 0) errors.push("O arquivo contém apenas o cabeçalho");
  if (data.length > MAX_CSV_ROWS) errors.push("O arquivo excede 1.000 linhas");
  if (errors.length) return { errors, rows: [] };
  return {
    errors,
    rows: data.map((values, index) => ({
      rowNumber: index + 2,
      payload: Object.fromEntries(
        CSV_HEADERS.map((h) => [
          h,
          String(values[normalized.indexOf(h)] ?? "").trim(),
        ]),
      ) as CsvPayload,
    })),
  };
}

export function validateCsvRow(
  payload: CsvPayload,
  venues: VenueLookup[],
  tags: TagLookup[],
) {
  const errors: string[] = [],
    warnings: string[] = [];
  const venueSlug = payload.venue_slug.trim().toLowerCase();
  const venue = venues.find((v) => v.slug === venueSlug);
  if (!venue) errors.push("Estabelecimento inexistente");
  else if (!["DRAFT", "PUBLISHED"].includes(venue.status))
    errors.push("Estabelecimento deve estar em rascunho ou publicado");
  if (!payload.title.trim()) errors.push("Título obrigatório");
  if (!validDate(payload.start_date)) errors.push("Data inicial inválida");
  if (!validTime(payload.start_time)) errors.push("Horário inicial inválido");
  if (!payload.timezone || !validTimezone(payload.timezone))
    errors.push("Timezone inválido");
  if (Boolean(payload.end_date) !== Boolean(payload.end_time))
    errors.push("Data e horário finais devem ser informados juntos");
  if (payload.end_date && !validDate(payload.end_date))
    errors.push("Data final inválida");
  if (payload.end_time && !validTime(payload.end_time))
    errors.push("Horário final inválido");
  const dateTimePairs = [
    ["last_entry_date", "last_entry_time", "limite de entrada"],
    ["open_bar_start_date", "open_bar_start_time", "início do open bar"],
    ["open_bar_end_date", "open_bar_end_time", "fim do open bar"],
  ] as const;
  for (const [dateField, timeField, label] of dateTimePairs) {
    if (Boolean(payload[dateField]) !== Boolean(payload[timeField]))
      errors.push(`Data e horário de ${label} devem ser informados juntos`);
    if (payload[dateField] && !validDate(payload[dateField]))
      errors.push(`Data de ${label} inválida`);
    if (payload[timeField] && !validTime(payload[timeField]))
      errors.push(`Horário de ${label} inválido`);
  }
  const isFree = /^(true|false)$/i.test(payload.is_free)
    ? payload.is_free.toLowerCase() === "true"
    : undefined;
  if (isFree === undefined) errors.push("Booleano is_free inválido");
  const hasOpenBar =
    payload.has_open_bar === ""
      ? false
      : /^(true|false)$/i.test(payload.has_open_bar)
        ? payload.has_open_bar.toLowerCase() === "true"
        : undefined;
  if (hasOpenBar === undefined)
    errors.push("Booleano has_open_bar inválido");
  const priceMin = decimal(payload.price_min, "Preço mínimo", errors),
    priceMax = decimal(payload.price_max, "Preço máximo", errors);
  const externalUrl = secureUrl(payload.external_url, "Link externo", errors),
    sourceUrl = secureUrl(payload.source_url, "URL da fonte", errors);
  const tagSlugs = [
    ...new Set(
      payload.tags
        .split("|")
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  const knownTags = tagSlugs
    .map((slug) => tags.find((t) => t.slug === slug))
    .filter((t): t is TagLookup => Boolean(t));
  const unknownTags = tagSlugs.filter(
    (slug) => !tags.some((t) => t.slug === slug),
  );
  if (unknownTags.length)
    warnings.push(`Tags ignoradas: ${unknownTags.join(", ")}`);
  if (
    errors.length ||
    !venue ||
    isFree === undefined ||
    hasOpenBar === undefined
  )
    return { errors, warnings, normalized: null };
  const result = eventSchema.safeParse({
    venueId: venue.id,
    title: payload.title,
    slug: "rascunho",
    description: payload.description || undefined,
    startLocal: `${payload.start_date}T${payload.start_time}:00`,
    endLocal: payload.end_date
      ? `${payload.end_date}T${payload.end_time}:00`
      : undefined,
    lastEntryLocal: payload.last_entry_date
      ? `${payload.last_entry_date}T${payload.last_entry_time}:00`
      : undefined,
    hasOpenBar,
    openBarDescription: payload.open_bar_description || undefined,
    openBarStartLocal: payload.open_bar_start_date
      ? `${payload.open_bar_start_date}T${payload.open_bar_start_time}:00`
      : undefined,
    openBarEndLocal: payload.open_bar_end_date
      ? `${payload.open_bar_end_date}T${payload.open_bar_end_time}:00`
      : undefined,
    timezone: payload.timezone,
    priceMin,
    priceMax,
    isFree,
    externalUrl,
    status: "DRAFT",
    tags: knownTags.map((t) => ({ tagId: t.id, weight: 1 })),
  });
  if (!result.success) {
    errors.push(...result.error.issues.map((i) => i.message));
    return { errors, warnings, normalized: null };
  }
  const built = buildEventData(result.data);
  return {
    errors,
    warnings,
    normalized: { ...built, sourceUrl, tags: result.data.tags },
  };
}
