import { createHash } from "node:crypto";
import { assertSafeRemoteUrl } from "../security/ssrf";
import { canonicalizeUrl } from "../domain/normalization";
import type { CollectedPage } from "../domain/types";

export async function fetchPublicPageWithBrowser(value: string, timeoutMs = 20_000): Promise<CollectedPage> {
  await assertSafeRemoteUrl(value);
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ userAgent: "ABoaCWB-Discovery/1.0 (+https://aboacwb.com.br; editorial event discovery)" });
    await context.route("**/*", async (route) => {
      try {
        await assertSafeRemoteUrl(route.request().url());
        await route.continue();
      } catch {
        await route.abort("blockedbyclient");
      }
    });
    const page = await context.newPage();
    const response = await page.goto(value, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    const finalUrl = page.url();
    await assertSafeRemoteUrl(finalUrl);
    const body = await page.content();
    if (Buffer.byteLength(body, "utf8") > 2_000_000) throw new Error("Página renderizada excede o limite permitido");
    const canonical = await page.locator("link[rel='canonical']").first().getAttribute("href").catch(() => null);
    return {
      requestedUrl: value,
      finalUrl,
      canonicalUrl: canonicalizeUrl(canonical ?? finalUrl, finalUrl),
      status: response?.status() ?? 200,
      contentType: response?.headers()["content-type"] ?? "text/html",
      contentLength: Buffer.byteLength(body, "utf8"),
      contentHash: createHash("sha256").update(body).digest("hex"),
      etag: response?.headers().etag ?? null,
      lastModified: response?.headers()["last-modified"] ?? null,
      body,
      fetchedAt: new Date().toISOString(),
      redirects: finalUrl === value ? [] : [finalUrl],
    };
  } finally {
    await browser.close();
  }
}
