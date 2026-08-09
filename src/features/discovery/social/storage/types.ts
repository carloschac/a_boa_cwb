export type SocialMediaStorageProviderName = "LOCAL" | "CLOUDINARY";
export type SocialMediaAssetVariantName = "ORIGINAL" | "ANALYSIS";

export interface SocialMediaUploadInput {
  buffer: Buffer;
  storageKey: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  fileSize: number;
  metadata?: Record<string, string>;
}

export interface StoredSocialMediaAsset {
  provider: SocialMediaStorageProviderName;
  storageKey: string;
  publicId: string | null;
  assetId: string | null;
  resourceType: string | null;
  deliveryType: string | null;
  format: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  fileSize: number | null;
}

export type SocialMediaAccess =
  | { kind: "LOCAL_FILE"; path: string }
  | { kind: "TEMPORARY_URL"; url: string; expiresAt: Date };

export interface SocialMediaStorage {
  readonly provider: SocialMediaStorageProviderName;
  upload(input: SocialMediaUploadInput): Promise<StoredSocialMediaAsset>;
  delete(asset: StoredSocialMediaAsset): Promise<void>;
  exists(asset: StoredSocialMediaAsset): Promise<boolean>;
  getAccessUrl(asset: StoredSocialMediaAsset, options?: { expiresInSeconds?: number }): Promise<SocialMediaAccess>;
}

export function sanitizeSocialStorageError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/(CLOUDINARY_URL|CLOUDINARY_API_SECRET|CLOUDINARY_API_KEY)\s*[=:]\s*\S+/gi, "$1=[REDACTED]")
    .replace(/cloudinary:\/\/[^\s]+/gi, "cloudinary://[REDACTED]")
    .replace(/api_secret=[^&\s]+/gi, "api_secret=[REDACTED]")
    .replace(/api_key=[^&\s]+/gi, "api_key=[REDACTED]")
    .replace(/[A-Za-z0-9_-]{80,}/g, "[REDACTED_LARGE_VALUE]")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 500);
}
