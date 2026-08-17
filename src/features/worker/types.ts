import type { PrismaClient } from "@/generated/prisma/client";

export type WorkerJob = "discovery" | "retention" | "all";

export interface WorkerContext {
  client: PrismaClient;
  environment: Record<string, string | undefined>;
  databaseUrl: string;
  databaseName: string;
  dryRun: boolean;
  now: Date;
  runId: string;
  log: WorkerLogger;
}

export interface WorkerLogEntry {
  timestamp: string;
  level: "info" | "warn" | "error";
  workerRunId: string;
  job: WorkerJob;
  sourceId?: string;
  status: string;
  durationMs?: number;
  errorCode?: string;
  details?: Record<string, unknown>;
}

export type WorkerLogger = (entry: WorkerLogEntry) => void;

export interface WorkerJobResult {
  job: Exclude<WorkerJob, "all">;
  evaluated: number;
  executed: number;
  successes: number;
  failures: number;
  candidates: number;
  details: Record<string, unknown>;
}
