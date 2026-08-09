import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  SocialMediaAccess,
  SocialMediaStorage,
  SocialMediaUploadInput,
  StoredSocialMediaAsset,
} from "./types";

export class LocalSocialMediaStorage implements SocialMediaStorage {
  readonly provider = "LOCAL" as const;
  private readonly root: string;

  constructor(root = process.env.SOCIAL_IMPORT_STORAGE_DIR ?? path.join(process.cwd(), "data", "social-imports")) {
    this.root = path.resolve(root);
  }

  async upload(input: SocialMediaUploadInput): Promise<StoredSocialMediaAsset> {
    const extension = extensionForMime(input.mimeType);
    const target = this.resolveKey(`${input.storageKey}.${extension}`);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, input.buffer, { flag: "wx" });
    return {
      provider: this.provider,
      storageKey: target,
      publicId: null,
      assetId: null,
      resourceType: "image",
      deliveryType: "local",
      format: extension === "jpg" ? "jpg" : extension,
      mimeType: input.mimeType,
      width: input.width,
      height: input.height,
      fileSize: input.fileSize,
    };
  }

  async delete(asset: StoredSocialMediaAsset): Promise<void> {
    const target = this.assertOwnedPath(asset.storageKey);
    await rm(target, { force: true });
  }

  async exists(asset: StoredSocialMediaAsset): Promise<boolean> {
    try {
      await stat(this.assertOwnedPath(asset.storageKey));
      return true;
    } catch (error) {
      if (isMissing(error)) return false;
      throw error;
    }
  }

  async getAccessUrl(asset: StoredSocialMediaAsset): Promise<SocialMediaAccess> {
    return { kind: "LOCAL_FILE", path: this.assertOwnedPath(asset.storageKey) };
  }

  async read(asset: StoredSocialMediaAsset): Promise<Buffer> {
    return readFile(this.assertOwnedPath(asset.storageKey));
  }

  private resolveKey(key: string): string {
    const normalized = key.replace(/\\/g, "/").replace(/^\/+/, "");
    if (normalized.split("/").some((part) => part === "..")) throw new Error("Chave de storage local inválida");
    return this.assertOwnedPath(path.resolve(this.root, normalized));
  }

  private assertOwnedPath(candidate: string): string {
    const resolved = path.resolve(candidate);
    if (resolved !== this.root && !resolved.startsWith(`${this.root}${path.sep}`)) {
      throw new Error("Caminho fora do storage social local");
    }
    return resolved;
  }
}

function extensionForMime(mimeType: string) {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  throw new Error("MIME não permitido no storage social");
}

function isMissing(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === "ENOENT");
}
