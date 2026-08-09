import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import {
  LocalSocialMediaStorage,
  type SocialMediaAssetVariantName,
  type SocialMediaStorage,
  type StoredSocialMediaAsset,
} from "./storage";

export const SOCIAL_IMAGE_MAX_BYTES = 6 * 1024 * 1024;
export const SOCIAL_IMAGE_MAX_DIMENSION = 1_600;
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp"]);

export interface PreparedSocialImage {
  slideId: string;
  originalFileName: string;
  contentHash: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  width: number;
  height: number;
  fileSize: number;
  original: { buffer: Buffer; width: number; height: number; mimeType: string; fileSize: number };
  analysis: { buffer: Buffer; width: number; height: number; mimeType: "image/jpeg"; fileSize: number };
}

export interface ProcessedSocialMediaAsset extends StoredSocialMediaAsset {
  variant: SocialMediaAssetVariantName;
}

export interface ProcessedSocialImage {
  slideId: string;
  originalFileName: string;
  originalStoragePath: string | null;
  analysisStoragePath: string | null;
  contentHash: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  width: number;
  height: number;
  fileSize: number;
  assets: ProcessedSocialMediaAsset[];
}

export async function prepareSocialImage(input: {
  buffer: Buffer;
  originalFileName: string;
  slideId?: string;
}): Promise<PreparedSocialImage> {
  if (!input.buffer.length || input.buffer.length > SOCIAL_IMAGE_MAX_BYTES) {
    throw new Error(`Imagem vazia ou acima de ${SOCIAL_IMAGE_MAX_BYTES} bytes`);
  }
  const probe = sharp(input.buffer, { failOn: "warning" });
  const metadata = await probe.metadata();
  if (!metadata.format || !ACCEPTED_FORMATS.has(metadata.format)) {
    throw new Error("Formato real inválido; envie JPEG, PNG ou WebP");
  }
  if (!metadata.width || !metadata.height) {
    throw new Error("Não foi possível obter as dimensões da imagem");
  }
  const mimeType = `image/${metadata.format}` as PreparedSocialImage["mimeType"];
  const analysis = await sharp(input.buffer, { failOn: "warning" })
    .rotate()
    .resize({
      width: SOCIAL_IMAGE_MAX_DIMENSION,
      height: SOCIAL_IMAGE_MAX_DIMENSION,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return {
    slideId: input.slideId ?? randomUUID(),
    originalFileName: input.originalFileName.split(/[\\/]/).at(-1)?.slice(0, 255) || "image",
    contentHash: createHash("sha256").update(input.buffer).digest("hex"),
    mimeType,
    width: analysis.info.width,
    height: analysis.info.height,
    fileSize: input.buffer.length,
    original: {
      buffer: input.buffer,
      width: metadata.width,
      height: metadata.height,
      mimeType,
      fileSize: input.buffer.length,
    },
    analysis: {
      buffer: analysis.data,
      width: analysis.info.width,
      height: analysis.info.height,
      mimeType: "image/jpeg",
      fileSize: analysis.data.length,
    },
  };
}

export async function storePreparedSocialImage(input: {
  prepared: PreparedSocialImage;
  importId: string;
  storage: SocialMediaStorage;
  namespace?: string;
}): Promise<ProcessedSocialImage> {
  const namespace = (input.namespace ?? "a-boa-cwb/social/imports").replace(/^\/+|\/+$/g, "");
  const baseKey = `${namespace}/${input.importId}/${input.prepared.slideId}`;
  const stored: ProcessedSocialMediaAsset[] = [];
  try {
    const original = await input.storage.upload({
      ...input.prepared.original,
      storageKey: `${baseKey}/original`,
      metadata: { importId: input.importId, slideId: input.prepared.slideId, variant: "ORIGINAL" },
    });
    stored.push({ variant: "ORIGINAL", ...original });
    const analysis = await input.storage.upload({
      ...input.prepared.analysis,
      storageKey: `${baseKey}/analysis`,
      metadata: { importId: input.importId, slideId: input.prepared.slideId, variant: "ANALYSIS" },
    });
    stored.push({ variant: "ANALYSIS", ...analysis });
  } catch (error) {
    await Promise.allSettled(stored.map((asset) => input.storage.delete(asset)));
    throw error;
  }
  return {
    slideId: input.prepared.slideId,
    originalFileName: input.prepared.originalFileName,
    originalStoragePath: stored.find((asset) => asset.variant === "ORIGINAL" && asset.provider === "LOCAL")?.storageKey ?? null,
    analysisStoragePath: stored.find((asset) => asset.variant === "ANALYSIS" && asset.provider === "LOCAL")?.storageKey ?? null,
    contentHash: input.prepared.contentHash,
    mimeType: input.prepared.mimeType,
    width: input.prepared.width,
    height: input.prepared.height,
    fileSize: input.prepared.fileSize,
    assets: stored,
  };
}

export async function processSocialImage(input: {
  buffer: Buffer;
  originalFileName: string;
  importId: string;
  position: number;
  storageRoot?: string;
}): Promise<ProcessedSocialImage> {
  const prepared = await prepareSocialImage({ buffer: input.buffer, originalFileName: input.originalFileName });
  return storePreparedSocialImage({
    prepared,
    importId: input.importId,
    storage: new LocalSocialMediaStorage(input.storageRoot),
    namespace: "legacy",
  });
}

export async function deleteProcessedSocialImages(images: ProcessedSocialImage[], storage: SocialMediaStorage) {
  const results = await Promise.allSettled(images.flatMap((image) => image.assets.map((asset) => storage.delete(asset))));
  const failure = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
  if (failure) throw failure.reason;
}

export async function socialImageAsBase64(
  asset: StoredSocialMediaAsset,
  storage: SocialMediaStorage,
): Promise<string> {
  const access = await storage.getAccessUrl(asset, { expiresInSeconds: 300 });
  if (access.kind === "LOCAL_FILE") {
    const { readFile } = await import("node:fs/promises");
    return (await readFile(access.path)).toString("base64");
  }
  const response = await fetch(access.url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Falha ao ler mídia protegida (${response.status})`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > SOCIAL_IMAGE_MAX_BYTES) throw new Error("Mídia protegida acima do limite");
  return buffer.toString("base64");
}

export function hashSocialCarousel(input: {
  postUrl: string;
  profileHandle: string;
  caption: string | null;
  publishedAt: string | null;
  imageHashes: string[];
  promptVersion: string;
}): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}
