import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { socialMediaStorageForProvider } from "@/features/discovery/social/storage";
import type { StoredSocialMediaAsset } from "@/features/discovery/social/storage";
import { sanitizeSocialStorageError } from "@/features/discovery/social/storage/types";
import { workerLog } from "./logging";
import type { WorkerContext, WorkerJobResult } from "./types";

const TERMINAL_SOCIAL_STATUSES = ["DRAFTS_CREATED", "FAILED", "DISCARDED"] as const;

interface RetentionDependencies {
  storageForProvider?: typeof socialMediaStorageForProvider;
}

export async function runRetentionJob(context: WorkerContext, dependencies: RetentionDependencies = {}): Promise<WorkerJobResult> {
  const batchSize = boundedInteger(context.environment.WORKER_RETENTION_BATCH_SIZE, 100, 1, 500);
  const retentionDays = boundedInteger(context.environment.SOCIAL_PROVIDER_ARTIFACT_RETENTION_DAYS, 90, 1, 3_650);
  const socialCutoff = new Date(context.now.getTime() - retentionDays * 86_400_000);
  const social = await retainSocialAssets(context, socialCutoff, batchSize, dependencies.storageForProvider ?? socialMediaStorageForProvider);
  const csvFiles = await clearCsvFiles(context.client, context, batchSize);
  const csvRows = await clearCsvRows(context.client, context, batchSize);
  const drafts = await clearDraftPayloads(context.client, context, batchSize);
  const executed = social.processed + csvFiles + csvRows + drafts;
  return {
    job: "retention",
    evaluated: social.evaluated + csvFiles + csvRows + drafts,
    executed,
    successes: executed - social.failures,
    failures: social.failures,
    candidates: 0,
    details: { retentionDays, batchSize, social, csvFiles, csvRows, importedDraftPayloads: drafts },
  };
}

async function retainSocialAssets(context: WorkerContext, cutoff: Date, batchSize: number, storageForProvider: typeof socialMediaStorageForProvider) {
  let evaluated = 0;
  let processed = 0;
  let failures = 0;
  while (true) {
    const assets = await context.client.socialMediaAsset.findMany({
      where: { deletedAt: null, createdAt: { lte: cutoff }, slide: { socialPostImport: { status: { in: [...TERMINAL_SOCIAL_STATUSES] } } } },
      orderBy: { createdAt: "asc" },
      take: batchSize,
    });
    if (!assets.length) break;
    evaluated += assets.length;
    let failedInBatch = false;
    for (const asset of assets) {
      if (context.dryRun) {
        processed++;
        continue;
      }
      try {
        const storage = storageForProvider(asset.provider, context.environment);
        await storage.delete(storedAsset(asset));
        await context.client.$transaction([
          context.client.socialMediaAsset.update({ where: { id: asset.id }, data: { deletedAt: context.now } }),
          context.client.auditLog.create({ data: { actorUserId: null, action: "WORKER_SOCIAL_ASSET_RETENTION", entityType: "SocialMediaAsset", entityId: asset.id, metadata: { provider: asset.provider, workerRunId: context.runId } } }),
        ]);
        processed++;
      } catch (error) {
        failures++;
        failedInBatch = true;
        context.log(workerLog({ level: "error", workerRunId: context.runId, job: "retention", status: "ASSET_DELETE_FAILED", errorCode: "STORAGE_DELETE_FAILED", details: { assetId: asset.id, provider: asset.provider, message: sanitizeSocialStorageError(error) } }));
      }
    }
    if (context.dryRun || failedInBatch || assets.length < batchSize) break;
  }
  return { evaluated, processed, failures };
}

async function clearCsvFiles(client: PrismaClient, context: WorkerContext, batchSize: number) {
  return clearInBatches(
    () => client.csvImport.findMany({ where: { originalContent: { not: null }, fileExpiresAt: { lte: context.now } }, select: { id: true }, orderBy: { fileExpiresAt: "asc" }, take: batchSize }),
    async (ids) => {
      if (context.dryRun) return;
      await client.$transaction([
        client.csvImport.updateMany({ where: { id: { in: ids } }, data: { originalContent: null, originalContentDeletedAt: context.now } }),
        ...ids.map((id) => client.auditLog.create({ data: { actorUserId: null, action: "WORKER_CSV_FILE_RETENTION", entityType: "CsvImport", entityId: id, metadata: { workerRunId: context.runId } } })),
      ]);
    },
    batchSize,
    context.dryRun,
  );
}

async function clearCsvRows(client: PrismaClient, context: WorkerContext, batchSize: number) {
  return clearInBatches(
    () => client.csvImportRow.findMany({ where: { rawPayload: { not: Prisma.DbNull }, rawPayloadExpiresAt: { lte: context.now } }, select: { id: true }, orderBy: { rawPayloadExpiresAt: "asc" }, take: batchSize }),
    async (ids) => {
      if (!context.dryRun) await client.csvImportRow.updateMany({ where: { id: { in: ids } }, data: { rawPayload: Prisma.DbNull, rawPayloadDeletedAt: context.now } });
    },
    batchSize,
    context.dryRun,
  );
}

async function clearDraftPayloads(client: PrismaClient, context: WorkerContext, batchSize: number) {
  return clearInBatches(
    () => client.importedEventDraft.findMany({ where: { rawPayload: { not: Prisma.DbNull }, rawPayloadExpiresAt: { lte: context.now } }, select: { id: true }, orderBy: { rawPayloadExpiresAt: "asc" }, take: batchSize }),
    async (ids) => {
      if (!context.dryRun) await client.importedEventDraft.updateMany({ where: { id: { in: ids } }, data: { rawPayload: Prisma.DbNull, rawPayloadDeletedAt: context.now } });
    },
    batchSize,
    context.dryRun,
  );
}

async function clearInBatches(
  find: () => Promise<Array<{ id: string }>>,
  clear: (ids: string[]) => Promise<void>,
  batchSize: number,
  dryRun: boolean,
) {
  let total = 0;
  while (true) {
    const rows = await find();
    if (!rows.length) break;
    total += rows.length;
    await clear(rows.map((row) => row.id));
    if (dryRun || rows.length < batchSize) break;
  }
  return total;
}

function storedAsset(asset: {
  provider: "LOCAL" | "CLOUDINARY";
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
}): StoredSocialMediaAsset {
  return { ...asset };
}

function boundedInteger(raw: string | undefined, fallback: number, minimum: number, maximum: number) {
  const value = Number(raw ?? fallback);
  return Number.isInteger(value) && value >= minimum && value <= maximum ? value : fallback;
}
