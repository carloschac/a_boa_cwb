import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { normalizeDatabaseUrl } from "@/lib/db/connection-string";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { WorkerLock } from "@/features/worker/lock";
import { runWorker } from "@/features/worker/runner";

dotenv.config({ path: ".env.local", quiet: true });
const testUrl = process.env.TEST_DATABASE_URL;
const describeDatabase = testUrl ? describe : describe.skip;

describeDatabase("worker persistence and CSV retention", () => {
  const suffix = randomUUID();
  const ids = { user: randomUUID(), source: randomUUID(), csv: randomUUID(), row: randomUUID(), draft: randomUUID() };
  let client: PrismaClient;
  let workerRunId: string | null = null;

  beforeAll(async () => {
    client = new PrismaClient({ adapter: new PrismaPg({ connectionString: normalizeDatabaseUrl(testUrl!) }) });
    await client.user.create({ data: { id: ids.user, email: `worker-${suffix}@example.test`, globalRole: "ADMIN" } });
    await client.agendaSource.create({ data: { id: ids.source, createdById: ids.user, name: `Worker source ${suffix}`, type: "CSV", status: "ACTIVE", crawlFrequency: "MANUAL", defaultConfidence: 0.5 } });
    await client.csvImport.create({ data: { id: ids.csv, uploadedById: ids.user, agendaSourceId: ids.source, originalFileName: "retention.csv", originalContent: Buffer.from("header\nvalue"), fileHash: suffix, fileExpiresAt: new Date("2026-01-01T00:00:00Z") } });
    await client.csvImportRow.create({ data: { id: ids.row, csvImportId: ids.csv, rowNumber: 2, rawPayload: { title: "Transient" }, rawPayloadExpiresAt: new Date("2026-01-01T00:00:00Z"), status: "VALID" } });
    await client.importedEventDraft.create({ data: { id: ids.draft, agendaSourceId: ids.source, title: "Retention draft", normalizedTitle: "retention draft", timezone: "America/Sao_Paulo", confidence: 0.5, rawPayload: { transient: true }, rawPayloadExpiresAt: new Date("2026-01-01T00:00:00Z") } });
    await client.discoverySettings.upsert({ where: { id: "global" }, create: { id: "global", publicationMode: "ALL_AS_DRAFT", aiVerificationMode: "MANUAL", updatedById: ids.user }, update: { publicationMode: "ALL_AS_DRAFT" } });
  });

  afterAll(async () => {
    if (workerRunId) await client.workerRun.deleteMany({ where: { id: workerRunId } });
    await client.auditLog.deleteMany({ where: { entityId: { in: [ids.csv, ids.row, ids.draft] } } });
    await client.importedEventDraft.deleteMany({ where: { id: ids.draft } });
    await client.csvImport.deleteMany({ where: { id: ids.csv } });
    await client.agendaSource.deleteMany({ where: { id: ids.source } });
    await client.user.deleteMany({ where: { id: ids.user } });
    await client.$disconnect();
  });

  it("records a worker run and clears only expired transient content", async () => {
    const lock: WorkerLock = { acquire: async () => true, release: async () => undefined, close: async () => undefined };
    const result = await runWorker({ client, job: "retention", dryRun: false, environment: { TEST_DATABASE_URL: testUrl, DATABASE_URL: testUrl, WORKER_ALLOW_ANTHROPIC: "false", WORKER_RETENTION_BATCH_SIZE: "2", SOCIAL_PROVIDER_ARTIFACT_RETENTION_DAYS: "90", SOCIAL_MEDIA_STORAGE: "local" }, databaseUrl: testUrl!, databaseName: "testdb", lock, log: () => undefined, now: new Date("2026-08-17T00:00:00Z") });
    workerRunId = result.runId;
    expect(result.status).toBe("COMPLETED");
    const [run, csv, row, draft] = await Promise.all([
      client.workerRun.findUniqueOrThrow({ where: { id: result.runId } }), client.csvImport.findUniqueOrThrow({ where: { id: ids.csv } }), client.csvImportRow.findUniqueOrThrow({ where: { id: ids.row } }), client.importedEventDraft.findUniqueOrThrow({ where: { id: ids.draft } }),
    ]);
    expect(run).toMatchObject({ jobType: "RETENTION", status: "COMPLETED", failures: 0 });
    expect(csv.originalContent).toBeNull();
    expect(row.rawPayload).toBeNull();
    expect(draft.rawPayload).toBeNull();
    expect(csv.originalContentDeletedAt).not.toBeNull();
    expect(row.rawPayloadDeletedAt).not.toBeNull();
    expect(draft.rawPayloadDeletedAt).not.toBeNull();
  });
});
