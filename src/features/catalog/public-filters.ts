import { addDays } from "date-fns";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";

export const PUBLIC_TIMEZONE = "America/Sao_Paulo";
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 48;

export type DateFilter = "today" | "tomorrow" | "weekend" | "7days" | "custom";
export type PublicSort = "date" | "recent" | "price" | "alpha";

export interface PublicFilters {
  q: string;
  date?: DateFilter | undefined;
  customDate?: string | undefined;
  neighborhood?: string | undefined;
  category?: string | undefined;
  price?: string | undefined;
  free: boolean;
  tags: string[];
  venue?: string | undefined;
  sort: PublicSort;
  page: number;
  pageSize: number;
}

type RawParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function many(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value : value ? [value] : []).flatMap((item) =>
    item.split(","),
  );
}

export function parsePublicFilters(params: RawParams): PublicFilters {
  const page = Math.max(1, Number.parseInt(one(params.page) ?? "1", 10) || 1);
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(
      1,
      Number.parseInt(one(params.pageSize) ?? String(DEFAULT_PAGE_SIZE), 10) ||
        DEFAULT_PAGE_SIZE,
    ),
  );
  const dateValue = one(params.date);
  const sortValue = one(params.sort);
  return {
    q: (one(params.q) ?? "").trim().slice(0, 120),
    ...(dateValue &&
    ["today", "tomorrow", "weekend", "7days", "custom"].includes(dateValue)
      ? { date: dateValue as DateFilter }
      : {}),
    ...(one(params.customDate) ? { customDate: one(params.customDate) } : {}),
    ...(one(params.neighborhood)
      ? { neighborhood: one(params.neighborhood) }
      : {}),
    ...(one(params.category) ? { category: one(params.category) } : {}),
    ...(one(params.price) ? { price: one(params.price) } : {}),
    free: one(params.free) === "true",
    tags: many(params.tags)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 10),
    ...(one(params.venue) ? { venue: one(params.venue) } : {}),
    sort: ["date", "recent", "price", "alpha"].includes(sortValue ?? "")
      ? (sortValue as PublicSort)
      : "date",
    page,
    pageSize,
  };
}

export function getDateRange(
  filter: DateFilter | undefined,
  customDate: string | undefined,
  now = new Date(),
) {
  if (!filter) return undefined;
  const today = formatInTimeZone(now, PUBLIC_TIMEZONE, "yyyy-MM-dd");
  const todayStart = fromZonedTime(`${today}T00:00:00`, PUBLIC_TIMEZONE);
  if (filter === "today")
    return { start: todayStart, end: addDays(todayStart, 1) };
  if (filter === "tomorrow")
    return { start: addDays(todayStart, 1), end: addDays(todayStart, 2) };
  if (filter === "7days")
    return { start: todayStart, end: addDays(todayStart, 7) };
  if (filter === "custom") {
    if (!customDate || !/^\d{4}-\d{2}-\d{2}$/.test(customDate))
      return undefined;
    const start = fromZonedTime(`${customDate}T00:00:00`, PUBLIC_TIMEZONE);
    return { start, end: addDays(start, 1) };
  }
  const weekday = toZonedTime(now, PUBLIC_TIMEZONE).getDay();
  const daysUntilSaturday = weekday === 0 ? 0 : (6 - weekday + 7) % 7;
  const start = addDays(todayStart, daysUntilSaturday);
  return { start, end: addDays(start, weekday === 0 ? 1 : 2) };
}

export function buildPageHref(current: URLSearchParams, page: number) {
  const params = new URLSearchParams(current);
  params.set("page", String(page));
  return `?${params.toString()}`;
}
