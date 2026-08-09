import { v2 as cloudinary, type UploadApiErrorResponse, type UploadApiResponse } from "cloudinary";
import type {
  SocialMediaAccess,
  SocialMediaStorage,
  SocialMediaUploadInput,
  StoredSocialMediaAsset,
} from "./types";
import { sanitizeSocialStorageError } from "./types";

type CloudinaryClient = typeof cloudinary;

export interface CloudinaryStorageConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export class CloudinarySocialMediaStorage implements SocialMediaStorage {
  readonly provider = "CLOUDINARY" as const;
  private readonly redactions: string[];

  constructor(
    config: CloudinaryStorageConfig,
    private readonly client: CloudinaryClient = cloudinary,
  ) {
    this.redactions = [config.apiKey, config.apiSecret, config.cloudName].filter(Boolean);
    this.client.config({
      cloud_name: config.cloudName,
      api_key: config.apiKey,
      api_secret: config.apiSecret,
      secure: true,
    });
  }

  async upload(input: SocialMediaUploadInput): Promise<StoredSocialMediaAsset> {
    const response = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = this.client.uploader.upload_stream(
        {
          public_id: normalizePublicId(input.storageKey),
          resource_type: "image",
          type: "authenticated",
          overwrite: false,
          unique_filename: false,
          use_filename: false,
          context: input.metadata,
        },
        (error: UploadApiErrorResponse | undefined, result: UploadApiResponse | undefined) => {
          if (error) reject(this.safeError("CLOUDINARY_UPLOAD_FAILED", error));
          else if (!result) reject(new Error("CLOUDINARY_UPLOAD_FAILED: resposta vazia"));
          else resolve(result);
        },
      );
      stream.end(input.buffer);
    });
    return {
      provider: this.provider,
      storageKey: response.public_id,
      publicId: response.public_id,
      assetId: typeof response.asset_id === "string" ? response.asset_id : null,
      resourceType: response.resource_type,
      deliveryType: response.type,
      format: response.format,
      mimeType: mimeForFormat(response.format),
      width: response.width ?? input.width,
      height: response.height ?? input.height,
      fileSize: response.bytes ?? input.fileSize,
    };
  }

  async delete(asset: StoredSocialMediaAsset): Promise<void> {
    const publicId = requiredPublicId(asset);
    let result;
    try {
      result = await this.client.uploader.destroy(publicId, {
        resource_type: resourceType(asset),
        type: deliveryType(asset),
        invalidate: true,
      });
    } catch (error) {
      throw this.safeError("CLOUDINARY_DELETE_FAILED", error);
    }
    if (!result || !["ok", "not found"].includes(String(result.result).toLowerCase())) {
      throw new Error(`CLOUDINARY_DELETE_FAILED: ${String(result?.result ?? "resposta vazia")}`);
    }
  }

  async exists(asset: StoredSocialMediaAsset): Promise<boolean> {
    try {
      await this.client.api.resource(requiredPublicId(asset), {
        resource_type: resourceType(asset),
        type: deliveryType(asset),
      });
      return true;
    } catch (error) {
      if (cloudinaryStatus(error) === 404) return false;
      throw this.safeError("CLOUDINARY_EXISTS_FAILED", error);
    }
  }

  async getAccessUrl(asset: StoredSocialMediaAsset, options: { expiresInSeconds?: number } = {}): Promise<SocialMediaAccess> {
    const expiresInSeconds = options.expiresInSeconds ?? 300;
    if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 30 || expiresInSeconds > 900) {
      throw new Error("Validade do acesso deve ficar entre 30 e 900 segundos");
    }
    const format = asset.format?.replace(/^\./, "");
    if (!format) throw new Error("Formato do asset Cloudinary ausente");
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1_000);
    const url = this.client.utils.private_download_url(requiredPublicId(asset), format, {
      resource_type: resourceType(asset),
      type: deliveryType(asset),
      expires_at: Math.floor(expiresAt.getTime() / 1_000),
      attachment: false,
    });
    return { kind: "TEMPORARY_URL", url, expiresAt };
  }

  private safeError(code: string, error: unknown) {
    let message = sanitizeSocialStorageError(error);
    for (const value of this.redactions) message = message.replaceAll(value, "[REDACTED]");
    return new Error(`${code}: ${message}`);
  }
}

export function cloudinaryConfigFromEnvironment(environment: Record<string, string | undefined> = process.env): CloudinaryStorageConfig {
  const cloudName = environment.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = environment.CLOUDINARY_API_KEY?.trim();
  const apiSecret = environment.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) throw new Error("Configuração Cloudinary incompleta");
  return { cloudName, apiKey, apiSecret };
}

function normalizePublicId(value: string) {
  const normalized = value.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!normalized || normalized.split("/").some((part) => part === "..")) throw new Error("Public ID Cloudinary inválido");
  return normalized;
}

function requiredPublicId(asset: StoredSocialMediaAsset) {
  if (!asset.publicId) throw new Error("Public ID Cloudinary ausente");
  return asset.publicId;
}

function resourceType(asset: StoredSocialMediaAsset) {
  return (asset.resourceType ?? "image") as "image";
}

function deliveryType(asset: StoredSocialMediaAsset) {
  return (asset.deliveryType ?? "authenticated") as "authenticated";
}

function cloudinaryStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const value = (error as { http_code?: unknown; status?: unknown }).http_code ?? (error as { status?: unknown }).status;
  return typeof value === "number" ? value : null;
}

function mimeForFormat(format: string | undefined) {
  if (!format) return null;
  return format === "jpg" || format === "jpeg" ? "image/jpeg" : `image/${format}`;
}
