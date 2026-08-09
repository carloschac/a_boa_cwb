import { createHash } from "node:crypto";
import { assertSafeRemoteUrl } from "../security/ssrf";
import { canonicalizeUrl } from "../domain/normalization";
import type { CollectedPage } from "../domain/types";

const USER_AGENT = "ABoaCWB-Discovery/1.0 (+https://aboacwb.com.br; editorial event discovery)";

export interface PageFetcherOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  etag?: string | null;
  lastModified?: string | null;
  fetchImpl?: typeof fetch;
}

export async function fetchPublicPage(value: string, options: PageFetcherOptions = {}): Promise<CollectedPage> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const maxBytes = options.maxBytes ?? 2_000_000;
  const maxRedirects = options.maxRedirects ?? 4;
  const redirects: string[] = [];
  let current = (await assertSafeRemoteUrl(value)).toString();
  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount++) {
    await assertSafeRemoteUrl(current);
    const response = await fetchImpl(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml,application/ld+json,application/json;q=0.9,*/*;q=0.1",
        ...(options.etag ? { "if-none-match": options.etag } : {}),
        ...(options.lastModified ? { "if-modified-since": options.lastModified } : {}),
      },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Redirect sem destino");
      if (redirectCount === maxRedirects) throw new Error("Limite de redirects excedido");
      current = (await assertSafeRemoteUrl(new URL(location, current).toString())).toString();
      redirects.push(current);
      continue;
    }
    if (!response.ok && response.status !== 304) throw new Error(`Coleta HTTP falhou com status ${response.status}`);
    const bytes = response.status === 304 ? new Uint8Array() : await readLimitedBody(response, maxBytes);
    const body = new TextDecoder(detectCharset(response.headers.get("content-type"))).decode(bytes);
    const canonicalUrl = extractCanonicalUrl(body, current);
    return {
      requestedUrl: value,
      finalUrl: current,
      canonicalUrl,
      status: response.status,
      contentType: response.headers.get("content-type") ?? "application/octet-stream",
      contentLength: bytes.byteLength,
      contentHash: createHash("sha256").update(bytes).digest("hex"),
      etag: response.headers.get("etag"),
      lastModified: response.headers.get("last-modified"),
      body,
      fetchedAt: new Date().toISOString(),
      redirects,
    };
  }
  throw new Error("Falha inesperada de redirect");
}

async function readLimitedBody(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new Error("Resposta excede o limite permitido");
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("Resposta excede o limite permitido");
    }
    chunks.push(value);
  }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function extractCanonicalUrl(html: string, fallback: string): string {
  const match = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ?? html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  try {
    return canonicalizeUrl(match?.[1] ?? fallback, fallback);
  } catch {
    return canonicalizeUrl(fallback);
  }
}

function detectCharset(contentType: string | null): "utf-8" | "iso-8859-1" {
  return /charset=(?:iso-8859-1|latin1)/i.test(contentType ?? "") ? "iso-8859-1" : "utf-8";
}
