import { runDiscoveryPipeline } from "@/features/discovery/pipeline/discovery-pipeline";
import { isSourceDue, nextEligibleCollection } from "./scheduling";
import { sanitizedError, workerLog } from "./logging";
import type { WorkerContext, WorkerJobResult } from "./types";

export async function runDiscoveryJob(context: WorkerContext): Promise<WorkerJobResult> {
  const sources = await context.client.agendaSource.findMany({
    where: { status: "ACTIVE", crawlFrequency: { not: "MANUAL" }, sourceUrl: { not: null } },
    select: { id: true, status: true, crawlFrequency: true, lastSuccessfulRunAt: true, lastFailedRunAt: true, requiresBrowser: true },
    orderBy: { updatedAt: "asc" },
    take: 500,
  });
  const due = sources.filter((source) => isSourceDue(source, context.now));
  const concurrency = boundedInteger(context.environment.WORKER_DISCOVERY_CONCURRENCY, 2, 1, 4);
  const results = await mapWithConcurrency(due, concurrency, async (source) => {
    const started = Date.now();
    context.log(workerLog({ level: "info", workerRunId: context.runId, job: "discovery", sourceId: source.id, status: "STARTED", details: { dryRun: context.dryRun, requiresBrowser: source.requiresBrowser, nextEligibleAt: nextEligibleCollection(source) } }));
    try {
      const report = await runDiscoveryPipeline({
        client: context.client,
        sourceIds: [source.id],
        dryRun: context.dryRun,
        persist: !context.dryRun,
        secondCheckDelayMs: boundedInteger(context.environment.DISCOVERY_SECOND_CHECK_DELAY_MS, 60_000, 0, 60_000),
      });
      const failed = report.failures.length > 0;
      context.log(workerLog({ level: failed ? "warn" : "info", workerRunId: context.runId, job: "discovery", sourceId: source.id, status: failed ? "FAILED" : "COMPLETED", durationMs: Date.now() - started, details: { candidates: report.candidates, pagesFetched: report.urlsFetched, failures: report.failures } }));
      return { success: !failed, candidates: report.candidates };
    } catch (error) {
      const safe = sanitizedError(error);
      context.log(workerLog({ level: "error", workerRunId: context.runId, job: "discovery", sourceId: source.id, status: "FAILED", durationMs: Date.now() - started, errorCode: safe.code, details: { message: safe.message } }));
      return { success: false, candidates: 0 };
    }
  });
  const successes = results.filter((item) => item.success).length;
  return {
    job: "discovery",
    evaluated: sources.length,
    executed: due.length,
    successes,
    failures: results.length - successes,
    candidates: results.reduce((sum, item) => sum + item.candidates, 0),
    details: { concurrency, skippedNotDue: sources.length - due.length },
  };
}

export async function mapWithConcurrency<T, R>(items: T[], concurrency: number, operation: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  async function consume() {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await operation(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, consume));
  return results;
}

function boundedInteger(raw: string | undefined, fallback: number, minimum: number, maximum: number) {
  const value = Number(raw ?? fallback);
  return Number.isInteger(value) && value >= minimum && value <= maximum ? value : fallback;
}
