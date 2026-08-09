import { load } from "cheerio";
import { canonicalizeUrl } from "../domain/normalization";

export interface ExtractedMediaCandidate {
  type: "EVENT_COVER" | "VENUE_LOGO";
  url: string;
  sourceUrl: string;
  confidence: number;
  discoveryMethod: string;
  possibleFavicon: boolean;
}

export function extractMediaCandidates(html: string, sourceUrl: string): ExtractedMediaCandidate[] {
  const $ = load(html);
  const values: ExtractedMediaCandidate[] = [];
  const add = (type: ExtractedMediaCandidate["type"], url: string | undefined, confidence: number, method: string, possibleFavicon = false) => {
    if (!url) return;
    try {
      const canonical = canonicalizeUrl(url, sourceUrl);
      if (!/^https?:/i.test(canonical)) return;
      if (!values.some((item) => item.type === type && item.url === canonical)) values.push({ type, url: canonical, sourceUrl, confidence, discoveryMethod: method, possibleFavicon });
    } catch { /* ignore invalid media URL */ }
  };
  $("script[type='application/ld+json']").each((_index, element) => {
    try {
      const parsed = JSON.parse($(element).text()) as unknown;
      for (const node of flatten(parsed)) {
        const type = String(node["@type"] ?? "").toLowerCase();
        if (type === "event") add("EVENT_COVER", imageUrl(node.image), 100, "JSON_LD_EVENT_IMAGE");
        if (["organization", "localbusiness", "barornightclub", "restaurant"].includes(type)) add("VENUE_LOGO", imageUrl(node.logo), 100, "JSON_LD_ORGANIZATION_LOGO");
      }
    } catch { /* invalid JSON-LD */ }
  });
  add("EVENT_COVER", $("meta[property='og:image']").attr("content"), 85, "OPEN_GRAPH_IMAGE");
  $("img").each((_index, element) => {
    const label = `${$(element).attr("alt") ?? ""} ${$(element).attr("class") ?? ""}`.toLowerCase();
    if (label.includes("logo")) add("VENUE_LOGO", $(element).attr("src"), 80, "HTML_LOGO_IMAGE");
  });
  add("VENUE_LOGO", $("link[rel='apple-touch-icon']").attr("href"), 55, "APPLE_TOUCH_ICON", true);
  add("VENUE_LOGO", $("link[rel~='icon']").attr("href"), 30, "FAVICON", true);
  return values;
}

function flatten(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (!value || typeof value !== "object") return [];
  const object = value as Record<string, unknown>;
  return [...(object["@graph"] ? flatten(object["@graph"]) : []), object];
}
function imageUrl(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return imageUrl(value[0]);
  if (value && typeof value === "object") return typeof (value as Record<string, unknown>).url === "string" ? String((value as Record<string, unknown>).url) : undefined;
  return undefined;
}
