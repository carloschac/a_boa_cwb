import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import dotenv from "dotenv";
import {
  prepareSocialImage,
  storePreparedSocialImage,
  type ProcessedSocialMediaAsset,
} from "../src/features/discovery/social/image-processing";
import { configuredSocialMediaStorage, sanitizeSocialStorageError } from "../src/features/discovery/social/storage";

dotenv.config({ path: ".env.local", quiet: true });

async function main() {
  assertControlledExecution();
  const storage = configuredSocialMediaStorage();
  if (storage.provider !== "CLOUDINARY") throw new Error("O smoke real exige storage Cloudinary");

  const runId = randomUUID();
  const slideId = randomUUID();
  const namespace = "a-boa-cwb/test/social-storage";
  const fixture = await readFile("tests/fixtures/social/tangie/weekly-schedule.png");
  const prepared = await prepareSocialImage({ buffer: fixture, originalFileName: "weekly-schedule.png", slideId });
  const uploaded: ProcessedSocialMediaAsset[] = [];
  const report: Record<string, unknown> = {
    mode: "REAL_CLOUDINARY_STORAGE_MODE",
    validationRuns: 1,
    database: "testdb",
    namespace,
    anthropicCalls: 0,
    databaseAccesses: 0,
    publications: 0,
  };

  try {
    const stored = await storePreparedSocialImage({ prepared, importId: runId, storage, namespace });
    uploaded.push(...stored.assets);
    report.uploadedVariants = uploaded.map((asset) => asset.variant);
    report.stableIdentifiers = uploaded.every((asset) => Boolean(asset.publicId && asset.assetId));
    report.metadataValid = uploaded.every((asset) => asset.provider === "CLOUDINARY" && asset.resourceType === "image" && asset.deliveryType === "authenticated" && Boolean(asset.format && asset.mimeType && asset.width && asset.height && asset.fileSize));
    report.existsAfterUpload = await Promise.all(uploaded.map((asset) => storage.exists(asset)));

    const accessChecks = [];
    const unsignedChecks = [];
    for (const asset of uploaded) {
      const access = await storage.getAccessUrl(asset, { expiresInSeconds: 120 });
      if (access.kind !== "TEMPORARY_URL") throw new Error("Cloudinary não retornou acesso temporário");
      const response = await fetch(access.url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
      const bytes = response.ok ? Buffer.from(await response.arrayBuffer()).length : 0;
      accessChecks.push({ variant: asset.variant, ok: response.ok, status: response.status, bytes: bytes > 0 });
      const unsigned = await fetch(unsignedUrl(asset), { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(30_000) });
      unsignedChecks.push({ variant: asset.variant, blocked: !unsigned.ok, status: unsigned.status });
    }
    report.temporaryAccess = accessChecks;
    report.unsignedAccess = unsignedChecks;
  } finally {
    const deletionErrors: string[] = [];
    for (const asset of [...uploaded].reverse()) {
      try {
        await storage.delete(asset);
      } catch (error) {
        deletionErrors.push(sanitizeSocialStorageError(error));
      }
    }
    report.deletionErrors = deletionErrors;
    report.existsAfterDelete = await Promise.all(uploaded.map((asset) => waitUntilMissing(() => storage.exists(asset))));
    report.cleaned = uploaded.length === 2 && deletionErrors.length === 0 && (report.existsAfterDelete as boolean[]).every((exists) => !exists);
    report.sanitizedAssetPath = `${namespace}/***/***/{original|analysis}`;
    console.log(JSON.stringify(report, null, 2));
  }

  if (report.stableIdentifiers !== true || report.metadataValid !== true) throw new Error("Metadados Cloudinary inválidos");
  if (!(report.existsAfterUpload as boolean[]).every(Boolean)) throw new Error("Asset não encontrado após upload");
  if (!(report.temporaryAccess as Array<{ ok: boolean }>).every(({ ok }) => ok)) throw new Error("Acesso temporário falhou");
  if (!(report.unsignedAccess as Array<{ blocked: boolean }>).every(({ blocked }) => blocked)) throw new Error("Asset não está protegido");
  if (report.cleaned !== true) throw new Error("Namespace de teste não foi limpo");
}

async function waitUntilMissing(check: () => Promise<boolean>) {
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      if (!(await check())) return false;
    } catch {
      // Fail closed: a provider error is not evidence that the asset is absent.
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  return true;
}

function assertControlledExecution() {
  if (process.env.ALLOW_REAL_CLOUDINARY_STORAGE_TEST !== "1" || process.env.CONFIRM_CLOUDINARY_STORAGE_CLEANUP !== "1") {
    throw new Error("Defina as duas confirmações explícitas do smoke Cloudinary");
  }
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl || new URL(testUrl).pathname.slice(1).toLowerCase() !== "testdb") throw new Error("TEST_DATABASE_URL deve apontar para testdb");
  if (process.env.SOCIAL_MEDIA_STORAGE?.trim().toLowerCase() !== "cloudinary") throw new Error("SOCIAL_MEDIA_STORAGE deve ser cloudinary");
  if (process.env.ALLOW_REAL_ANTHROPIC === "1") throw new Error("Desative ALLOW_REAL_ANTHROPIC durante o smoke de storage");
}

function unsignedUrl(asset: ProcessedSocialMediaAsset) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloud || !asset.publicId || !asset.format) throw new Error("Metadados insuficientes para validar proteção");
  const publicId = asset.publicId.split("/").map(encodeURIComponent).join("/");
  return `https://res.cloudinary.com/${encodeURIComponent(cloud)}/image/authenticated/${publicId}.${encodeURIComponent(asset.format)}`;
}

main().catch((error) => {
  console.error(`CLOUDINARY_STORAGE_SMOKE_FAILED=${sanitizeSocialStorageError(error)}`);
  process.exitCode = 1;
});
