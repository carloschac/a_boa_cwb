import { randomUUID } from "node:crypto";
import type { PrismaClient, WorkerJobType } from "@/generated/prisma/client";
import { toAuditJson } from "@/features/audit/audit";
import { runDiscoveryJob } from "./discovery-job";
import { PostgresAdvisoryWorkerLock, type WorkerLock } from "./lock";
import { jsonWorkerLogger, sanitizedError, workerLog } from "./logging";
import { runRetentionJob } from "./retention-job";
import { assertWorkerPublicationSafety } from "./safety";
import type { WorkerContext, WorkerJob, WorkerJobResult, WorkerLogger } from "./types";

export interface RunWorkerInput {
  client: PrismaClient;
  job: WorkerJob;
  dryRun: boolean;
  environment: Record<string, string | undefined>;
  databaseUrl: string;
  databaseName: string;
  lock?: WorkerLock;
  log?: WorkerLogger;
  now?: Date;
}

export async function runWorker(input: RunWorkerInput) {
  const now = input.now ?? new Date();
  const log = input.log ?? jsonWorkerLogger;
  const lock = input.lock ?? new PostgresAdvisoryWorkerLock(input.databaseUrl);
  const lockNames = input.job === "all" ? ["a-boa-cwb:worker:discovery", "a-boa-cwb:worker:retention"] : [`a-boa-cwb:worker:${input.job}`];
  const acquired: string[] = [];
  const ephemeralRunId = randomUUID();
  let persistedRunId: string | null = null;
  try {
    for (const name of lockNames) {
      if (!(await lock.acquire(name))) {
        log(workerLog({ level: "warn", workerRunId: ephemeralRunId, job: input.job, status: "SKIPPED_LOCKED", details: { dryRun: input.dryRun } }));
        return { runId: ephemeralRunId, status: "SKIPPED" as const, results: [] };
      }
      acquired.push(name);
    }
    await assertWorkerPublicationSafety(input.client, input.environment);
    const database = await input.client.$queryRaw<Array<{ current_database: string }>>`select current_database()`;
    if (database[0]?.current_database !== input.databaseName) throw new Error("WORKER_DATABASE_IDENTITY_MISMATCH");
    if (!input.dryRun) {
      const run = await input.client.workerRun.create({ data: { jobType: input.job.toUpperCase() as WorkerJobType, dryRun: false, startedAt: now } });
      persistedRunId = run.id;
    }
    const runId = persistedRunId ?? ephemeralRunId;
    const context: WorkerContext = { client: input.client, environment: input.environment, databaseUrl: input.databaseUrl, databaseName: input.databaseName, dryRun: input.dryRun, now, runId, log };
    log(workerLog({ level: "info", workerRunId: runId, job: input.job, status: "STARTED", details: { dryRun: input.dryRun, databaseName: input.databaseName } }));
    const results: WorkerJobResult[] = [];
    if (input.job === "discovery" || input.job === "all") results.push(await runDiscoveryJob(context));
    if (input.job === "retention" || input.job === "all") results.push(await runRetentionJob(context));
    const totals = totalResults(results);
    const status = totals.failures > 0 ? (totals.successes > 0 ? "PARTIAL" : "FAILED") : "COMPLETED";
    const finishedAt = new Date();
    if (persistedRunId) {
      await input.client.workerRun.update({ where: { id: persistedRunId }, data: { status, finishedAt, durationMs: finishedAt.getTime() - now.getTime(), sourcesEvaluated: totals.evaluated, sourcesExecuted: totals.executed, successes: totals.successes, failures: totals.failures, candidatesDiscovered: totals.candidates, summary: toAuditJson(results) } });
    }
    log(workerLog({ level: status === "COMPLETED" ? "info" : "warn", workerRunId: runId, job: input.job, status, durationMs: finishedAt.getTime() - now.getTime(), details: { dryRun: input.dryRun, ...totals } }));
    return { runId, status, results };
  } catch (error) {
    const safe = sanitizedError(error);
    if (persistedRunId) {
      const finishedAt = new Date();
      await input.client.workerRun.update({ where: { id: persistedRunId }, data: { status: "FAILED", finishedAt, durationMs: finishedAt.getTime() - now.getTime(), errorMessage: safe.message } }).catch(() => undefined);
    }
    log(workerLog({ level: "error", workerRunId: persistedRunId ?? ephemeralRunId, job: input.job, status: "FAILED", errorCode: safe.code, details: { message: safe.message } }));
    throw error;
  } finally {
    for (const name of acquired.reverse()) await lock.release(name).catch(() => undefined);
    await lock.close().catch(() => undefined);
  }
}

function totalResults(results: WorkerJobResult[]) {
  return results.reduce((total, result) => ({ evaluated: total.evaluated + result.evaluated, executed: total.executed + result.executed, successes: total.successes + result.successes, failures: total.failures + result.failures, candidates: total.candidates + result.candidates }), { evaluated: 0, executed: 0, successes: 0, failures: 0, candidates: 0 });
}
