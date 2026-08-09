import { createHash } from "node:crypto";
import { assertSafeRemoteUrl } from "../security/ssrf";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface ImageValidationResult {
  valid: boolean;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  contentHash: string | null;
  reason: string | null;
}

export async function validateRemoteImage(url: string, fetchImpl: typeof fetch = fetch, maxBytes = 5_000_000): Promise<ImageValidationResult> {
  await assertSafeRemoteUrl(url);
  const response = await fetchImpl(url, { redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { "user-agent": "ABoaCWB-Discovery/1.0", accept: "image/jpeg,image/png,image/webp" } });
  const mime = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? null;
  if (!response.ok) return invalid(mime, `HTTP ${response.status}`);
  if (!mime || !ALLOWED.has(mime)) return invalid(mime, "MIME não permitido");
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > maxBytes) return invalid(mime, "Imagem excede o limite");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > maxBytes) return invalid(mime, "Imagem excede o limite");
  const actual = detectMime(bytes);
  if (actual !== mime) return invalid(mime, "MIME declarado não corresponde ao conteúdo");
  const dimensions = readDimensions(bytes, mime);
  if (!dimensions) return invalid(mime, "Dimensões não identificadas");
  if (dimensions.width < 128 || dimensions.height < 128) return { ...invalid(mime, "Imagem muito pequena"), ...dimensions };
  return { valid: true, mimeType: mime, ...dimensions, contentHash: createHash("sha256").update(bytes).digest("hex"), reason: null };
}

function invalid(mimeType: string | null, reason: string): ImageValidationResult { return { valid: false, mimeType, width: null, height: null, contentHash: null, reason }; }
function detectMime(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}
function readDimensions(bytes: Uint8Array, mime: string): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (mime === "image/png" && bytes.length >= 24) return { width: view.getUint32(16), height: view.getUint32(20) };
  if (mime === "image/webp" && bytes.length >= 30) {
    const chunk = String.fromCharCode(...bytes.slice(12, 16));
    if (chunk === "VP8X") return { width: 1 + bytes[24]! + (bytes[25]! << 8) + (bytes[26]! << 16), height: 1 + bytes[27]! + (bytes[28]! << 8) + (bytes[29]! << 16) };
    if (chunk === "VP8 " && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    if (chunk === "VP8L" && bytes[20] === 0x2f) return { width: 1 + (((bytes[22]! & 0x3f) << 8) | bytes[21]!), height: 1 + (((bytes[24]! & 0x0f) << 10) | (bytes[23]! << 2) | ((bytes[22]! & 0xc0) >> 6)) };
  }
  if (mime === "image/jpeg") {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset++; continue; }
      const marker = bytes[offset + 1]!;
      const length = view.getUint16(offset + 2);
      if (marker >= 0xc0 && marker <= 0xc3) return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
      offset += 2 + length;
    }
  }
  return null;
}
