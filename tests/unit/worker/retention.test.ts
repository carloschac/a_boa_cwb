import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { runRetentionJob } from "@/features/worker/retention-job";
import type { SocialMediaStorage } from "@/features/discovery/social/storage";
import type { WorkerContext } from "@/features/worker/types";

const asset = {
  id: "asset-1",
  socialPostSlideId: "slide-1",
  variant: "ANALYSIS" as const,
  provider: "CLOUDINARY" as const,
  storageKey: "safe/key",
  publicId: "safe/key",
  assetId: "cloudinary-asset",
  resourceType: "image",
  deliveryType: "authenticated",
  format: "jpg",
  mimeType: "image/jpeg",
  width: 100,
  height: 100,
  fileSize: 100,
  deletedAt: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

describe("retention worker", () => {
  it("deletes an eligible provider asset and marks it only after provider success", async () => {
    const { client, socialUpdate } = fakeClient([[asset], []]);
    const storage = fakeStorage();
    const result = await runRetentionJob(context(client), { storageForProvider: () => storage });
    expect(storage.delete).toHaveBeenCalledOnce();
    expect(socialUpdate).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "asset-1" }, data: { deletedAt: expect.any(Date) } }));
    expect(result.failures).toBe(0);
  });

  it("is idempotent when there are no eligible assets", async () => {
    const { client } = fakeClient([[]]);
    const storage = fakeStorage();
    const result = await runRetentionJob(context(client), { storageForProvider: () => storage });
    expect(storage.delete).not.toHaveBeenCalled();
    expect(result.executed).toBe(0);
  });

  it("does not mark an asset deleted when provider deletion fails", async () => {
    const { client, socialUpdate } = fakeClient([[asset]]);
    const storage = fakeStorage();
    vi.mocked(storage.delete).mockRejectedValueOnce(new Error("CLOUDINARY_DELETE_FAILED: unavailable"));
    const result = await runRetentionJob(context(client), { storageForProvider: () => storage });
    expect(socialUpdate).not.toHaveBeenCalled();
    expect(result.failures).toBe(1);
  });

  it("reports dry-run without deleting storage or payloads", async () => {
    const { client, csvUpdate, rowUpdate, draftUpdate } = fakeClient([[asset]], [{ id: "csv-1" }], [{ id: "row-1" }], [{ id: "draft-1" }]);
    const storage = fakeStorage();
    const result = await runRetentionJob(context(client, true), { storageForProvider: () => storage });
    expect(result.executed).toBe(4);
    expect(storage.delete).not.toHaveBeenCalled();
    expect(csvUpdate).not.toHaveBeenCalled();
    expect(rowUpdate).not.toHaveBeenCalled();
    expect(draftUpdate).not.toHaveBeenCalled();
  });

  it("clears CSV file and raw payload fields without deleting their records", async () => {
    const { client, csvUpdate, rowUpdate, draftUpdate } = fakeClient([[]], [{ id: "csv-1" }], [{ id: "row-1" }], [{ id: "draft-1" }]);
    const result = await runRetentionJob(context(client), { storageForProvider: () => fakeStorage() });
    expect(result.executed).toBe(3);
    expect(csvUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ originalContent: null }) }));
    expect(rowUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ rawPayloadDeletedAt: expect.any(Date) }) }));
    expect(draftUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ rawPayloadDeletedAt: expect.any(Date) }) }));
  });
});

function context(client: PrismaClient, dryRun = false): WorkerContext {
  return { client, environment: { WORKER_RETENTION_BATCH_SIZE: "100", SOCIAL_PROVIDER_ARTIFACT_RETENTION_DAYS: "90" }, databaseUrl: "postgresql://x:x@localhost/testdb", databaseName: "testdb", dryRun, now: new Date("2026-08-16T12:00:00Z"), runId: "worker-1", log: vi.fn() };
}

function fakeStorage(): SocialMediaStorage {
  return { provider: "CLOUDINARY", upload: vi.fn(), delete: vi.fn(), exists: vi.fn(), getAccessUrl: vi.fn() };
}

function fakeClient(
  socialBatches: Array<typeof asset[]>,
  csvRows: Array<{ id: string }> = [],
  rawRows: Array<{ id: string }> = [],
  drafts: Array<{ id: string }> = [],
) {
  const socialFind = vi.fn();
  for (const batch of socialBatches) socialFind.mockResolvedValueOnce(batch);
  socialFind.mockResolvedValue([]);
  const socialUpdate = vi.fn().mockResolvedValue({});
  const csvUpdate = vi.fn().mockResolvedValue({ count: csvRows.length });
  const rowUpdate = vi.fn().mockResolvedValue({ count: rawRows.length });
  const draftUpdate = vi.fn().mockResolvedValue({ count: drafts.length });
  const client = {
    socialMediaAsset: { findMany: socialFind, update: socialUpdate },
    csvImport: { findMany: onceThenEmpty(csvRows), updateMany: csvUpdate },
    csvImportRow: { findMany: onceThenEmpty(rawRows), updateMany: rowUpdate },
    importedEventDraft: { findMany: onceThenEmpty(drafts), updateMany: draftUpdate },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(async (operations: Array<Promise<unknown>>) => Promise.all(operations)),
  } as unknown as PrismaClient;
  return { client, socialUpdate, csvUpdate, rowUpdate, draftUpdate };
}

function onceThenEmpty<T>(rows: T[]) {
  return vi.fn().mockResolvedValueOnce(rows).mockResolvedValue([]);
}
