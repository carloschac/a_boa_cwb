import { Writable } from "node:stream";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { v2 as cloudinary } from "cloudinary";
import {
  CloudinarySocialMediaStorage,
  LocalSocialMediaStorage,
  cloudinaryConfigFromEnvironment,
  configuredSocialMediaStorage,
  sanitizeSocialStorageError,
} from "@/features/discovery/social/storage";
import { prepareSocialImage, storePreparedSocialImage } from "@/features/discovery/social/image-processing";

const tempRoots: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(tempRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("social media storage", () => {
  it("uploads, reads and deletes ORIGINAL and ANALYSIS locally", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "social-storage-"));
    tempRoots.push(root);
    const storage = new LocalSocialMediaStorage(root);
    const source = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#ff6600" } }).png().toBuffer();
    const prepared = await prepareSocialImage({ buffer: source, originalFileName: "fixture.png", slideId: "slide-a" });
    const stored = await storePreparedSocialImage({ prepared, importId: "import-a", storage });

    expect(stored.assets.map((asset) => asset.variant)).toEqual(["ORIGINAL", "ANALYSIS"]);
    expect(stored.assets.every((asset) => asset.provider === "LOCAL")).toBe(true);
    for (const asset of stored.assets) expect(await storage.exists(asset)).toBe(true);
    expect(await readFile(stored.originalStoragePath!)).toEqual(source);
    for (const asset of stored.assets) await storage.delete(asset);
    for (const asset of stored.assets) {
      expect(await storage.exists(asset)).toBe(false);
      await expect(storage.delete(asset)).resolves.toBeUndefined();
    }
  });

  it("uploads authenticated Cloudinary assets and preserves stable identifiers", async () => {
    const mock = cloudinaryMock();
    const storage = new CloudinarySocialMediaStorage(credentials(), mock.client);
    const asset = await storage.upload(uploadInput("a-boa-cwb/test/social-storage/import/slide/original"));

    expect(asset).toMatchObject({
      provider: "CLOUDINARY",
      publicId: "a-boa-cwb/test/social-storage/import/slide/original",
      assetId: "asset-stable-id",
      resourceType: "image",
      deliveryType: "authenticated",
      format: "png",
    });
    expect(mock.uploadOptions()).toMatchObject({ type: "authenticated", overwrite: false, unique_filename: false });
    await expect(storage.exists(asset)).resolves.toBe(true);
    const access = await storage.getAccessUrl(asset, { expiresInSeconds: 120 });
    expect(access.kind).toBe("TEMPORARY_URL");
    expect(mock.privateDownload).toHaveBeenCalledWith(asset.publicId, "png", expect.objectContaining({ type: "authenticated", attachment: false }));
    await expect(storage.delete(asset)).resolves.toBeUndefined();
    mock.destroy.mockResolvedValueOnce({ result: "not found" });
    await expect(storage.delete(asset)).resolves.toBeUndefined();
  });

  it("propagates sanitized upload and delete failures", async () => {
    const uploadFailure = cloudinaryMock({ uploadError: "api_secret=top-secret CLOUDINARY_API_KEY=key-value" });
    const uploadStorage = new CloudinarySocialMediaStorage(credentials(), uploadFailure.client);
    await expect(uploadStorage.upload(uploadInput("safe/key"))).rejects.not.toThrow(/top-secret|key-value/);

    const deleteFailure = cloudinaryMock();
    deleteFailure.destroy.mockRejectedValueOnce(new Error("top-secret"));
    const deleteStorage = new CloudinarySocialMediaStorage(credentials(), deleteFailure.client);
    await expect(deleteStorage.delete(cloudAsset())).rejects.not.toThrow("top-secret");
  });

  it("fails closed for invalid configuration and production without Cloudinary", () => {
    expect(() => cloudinaryConfigFromEnvironment({})).toThrow("Configuração Cloudinary incompleta");
    expect(() => configuredSocialMediaStorage({ NODE_ENV: "production" })).toThrow("SOCIAL_MEDIA_STORAGE=cloudinary");
    expect(() => configuredSocialMediaStorage({ NODE_ENV: "production", SOCIAL_MEDIA_STORAGE: "local" })).toThrow("SOCIAL_MEDIA_STORAGE=cloudinary");
    expect(() => configuredSocialMediaStorage({ SOCIAL_MEDIA_STORAGE: "invalid" })).toThrow("local ou cloudinary");
  });

  it("sanitizes storage diagnostics", () => {
    const value = sanitizeSocialStorageError(new Error("CLOUDINARY_API_SECRET=hidden cloudinary://key:secret@cloud"));
    expect(value).not.toContain("hidden");
    expect(value).not.toContain("key:secret");
  });
});

function credentials() {
  return { cloudName: "test-cloud", apiKey: "key-value", apiSecret: "top-secret" };
}

function uploadInput(storageKey: string) {
  return { buffer: Buffer.from("image"), storageKey, mimeType: "image/png", width: 10, height: 10, fileSize: 5 };
}

function cloudAsset() {
  return { provider: "CLOUDINARY" as const, storageKey: "safe/key", publicId: "safe/key", assetId: "asset-stable-id", resourceType: "image", deliveryType: "authenticated", format: "png", mimeType: "image/png", width: 10, height: 10, fileSize: 5 };
}

function cloudinaryMock(options: { uploadError?: string } = {}) {
  let latestUploadOptions: unknown;
  const destroy = vi.fn().mockResolvedValue({ result: "ok" });
  const privateDownload = vi.fn().mockReturnValue("https://protected.example.test/temporary");
  const client = {
    config: vi.fn(),
    uploader: {
      upload_stream: vi.fn((uploadOptions: unknown, callback: (error?: unknown, result?: unknown) => void) => {
        latestUploadOptions = uploadOptions;
        return new Writable({
          write(_chunk, _encoding, done) { done(); },
          final(done) {
            if (options.uploadError) callback({ message: options.uploadError });
            else callback(undefined, {
              public_id: "a-boa-cwb/test/social-storage/import/slide/original",
              asset_id: "asset-stable-id",
              resource_type: "image",
              type: "authenticated",
              format: "png",
              width: 10,
              height: 10,
              bytes: 5,
            });
            done();
          },
        });
      }),
      destroy,
    },
    api: { resource: vi.fn().mockResolvedValue({ public_id: "safe/key" }) },
    utils: { private_download_url: privateDownload },
  } as unknown as typeof cloudinary;
  return { client, destroy, privateDownload, uploadOptions: () => latestUploadOptions };
}
