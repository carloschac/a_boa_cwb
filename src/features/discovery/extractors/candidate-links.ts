import { load } from "cheerio";
import { canonicalizeUrl } from "../domain/normalization";

const EVENT_HINT = /\b(evento|eventos|agenda|programa[cç][aã]o|show|shows|festa|festas|ingresso|ingressos|ticket|tickets)\b/i;

export function discoverCandidateLinks(
  html: string,
  baseUrl: string,
  allowedDomains: string[] = [],
  limit = 3,
): string[] {
  const $ = load(html);
  const base = new URL(baseUrl);
  const domains = new Set([base.hostname.toLowerCase(), ...allowedDomains.map((domain) => domain.toLowerCase().replace(/^www\./, ""))]);
  const results: string[] = [];
  $("a[href]").each((_index, element) => {
    if (results.length >= limit) return false;
    const href = $(element).attr("href");
    const label = `${$(element).text()} ${href ?? ""}`.replace(/\s+/g, " ");
    if (!href || !EVENT_HINT.test(label)) return;
    try {
      const url = canonicalizeUrl(href, baseUrl);
      const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
      if (![...domains].some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))) return;
      if (!results.includes(url)) results.push(url);
    } catch { /* invalid candidate link */ }
  });
  return results;
}
