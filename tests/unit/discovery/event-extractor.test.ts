import { describe, expect, it } from "vitest";
import { extractEventsFromPage } from "@/features/discovery/extractors/event-extractor";
import { extractMediaCandidates } from "@/features/discovery/extractors/media-extractor";
import type { CollectedPage } from "@/features/discovery/domain/types";
import { discoverCandidateLinks } from "@/features/discovery/extractors/candidate-links";

const context = { venueId: "venue-1", venueName: "Casa Teste", sourceType: "OFFICIAL_WEBSITE", sourceTrustLevel: "OFFICIAL_VENUE" };
function page(body: string): CollectedPage { return { requestedUrl: "https://example.com/a", finalUrl: "https://example.com/a", canonicalUrl: "https://example.com/a", status: 200, contentType: "text/html", contentLength: body.length, contentHash: "hash", etag: null, lastModified: null, body, fetchedAt: "2026-08-05T12:00:00.000Z", redirects: [] }; }

describe("event discovery extractors", () => {
  it("extracts an explicit JSON-LD Event without inventing optional values", () => {
    const [event] = extractEventsFromPage(page(`<script type="application/ld+json">{"@type":"Event","name":"Noite Teste","startDate":"2026-08-20T21:00:00-03:00","location":{"@type":"Place","name":"Casa Teste","address":"Rua Um"},"isAccessibleForFree":true,"image":"/cover.webp"}</script>`), context);
    expect(event).toMatchObject({ title: "Noite Teste", startAt: "2026-08-21T00:00:00.000Z", endAt: null, priceMin: null, isFree: true, hasOpenBar: null });
    expect(event?.fields.startAt?.status).toBe("CONFIRMED");
  });

  it("extracts multiple events from @graph", () => {
    const events = extractEventsFromPage(page(`<script type="application/ld+json">{"@graph":[{"@type":"Event","name":"A","startDate":"2026-08-20T20:00:00-03:00"},{"@type":"Event","name":"B","startDate":"2026-08-21T20:00:00-03:00"}]}</script>`), context);
    expect(events.map((event) => event.title)).toEqual(["A", "B"]);
  });

  it("preserves explicit paid, last-entry and open-bar data across midnight", () => {
    const [event] = extractEventsFromPage(page(`<script type="application/ld+json">{"@type":"Event","name":"Virada","startDate":"2026-08-20T23:00:00-03:00","lastEntryTime":"2026-08-21T01:00:00-03:00","endDate":"2026-08-21T04:00:00-03:00","isAccessibleForFree":false,"hasOpenBar":true,"openBarDescription":"Bebidas selecionadas","openBarStartDate":"2026-08-20T23:00:00-03:00","openBarEndDate":"2026-08-21T02:00:00-03:00"}</script>`), context);
    expect(event).toMatchObject({ isFree: false, hasOpenBar: true, openBarDescription: "Bebidas selecionadas", startAt: "2026-08-21T02:00:00.000Z", lastEntryAt: "2026-08-21T04:00:00.000Z", endAt: "2026-08-21T07:00:00.000Z" });
  });

  it("ignores invalid JSON-LD and falls back to OpenGraph and semantic HTML", () => {
    const [event] = extractEventsFromPage(page(`<script type="application/ld+json">{invalid</script><meta property="og:title" content="Evento OG"><meta property="og:description" content="Descrição"><time datetime="2026-08-20T22:00:00-03:00"></time>`), context);
    expect(event).toMatchObject({ title: "Evento OG", description: "Descrição", startAt: "2026-08-21T01:00:00.000Z" });
  });

  it("returns no event for a page without event signals", () => {
    expect(extractEventsFromPage(page("<html><p>Contato</p></html>"), context)).toEqual([]);
  });

  it("discovers covers and logos with ordered evidence", () => {
    const media = extractMediaCandidates(`<script type="application/ld+json">{"@graph":[{"@type":"Event","image":"/event.jpg"},{"@type":"Organization","logo":"/logo.png"}]}</script><meta property="og:image" content="/og.jpg"><link rel="icon" href="/tiny.png">`, "https://example.com/event");
    expect(media).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "EVENT_COVER", discoveryMethod: "JSON_LD_EVENT_IMAGE", confidence: 100 }),
      expect.objectContaining({ type: "VENUE_LOGO", discoveryMethod: "JSON_LD_ORGANIZATION_LOGO", confidence: 100 }),
      expect.objectContaining({ possibleFavicon: true, confidence: 30 }),
    ]));
  });

  it("discovers only event-like links on allowed official domains", () => {
    const links = discoverCandidateLinks(`<a href="/agenda">Agenda</a><a href="https://tickets.example.com/evento/1">Ingressos</a><a href="https://evil.example/eventos">Eventos</a><a href="/contato">Contato</a>`, "https://example.com", ["tickets.example.com"]);
    expect(links).toEqual(["https://example.com/agenda", "https://tickets.example.com/evento/1"]);
  });
});
