import type { WorkerLogEntry, WorkerLogger } from "./types";

const SECRET_KEY = /(secret|token|password|authorization|cookie|database_url|signed.?url|api.?key)/i;

export function sanitizeWorkerValue(value: unknown, key = ""): unknown {
  if (SECRET_KEY.test(key)) return "[REDACTED]";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") {
    return value
      .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "postgresql://[REDACTED]")
      .replace(/(authorization|api[_-]?key|token|secret|password)\s*[=:]\s*\S+/gi, "$1=[REDACTED]")
      .replace(/[A-Za-z0-9_-]{100,}/g, "[REDACTED_LARGE_VALUE]")
      .replace(/[\r\n]+/g, " ")
      .slice(0, 1_000);
  }
  if (Array.isArray(value)) return value.map((item) => sanitizeWorkerValue(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([childKey, child]) => [childKey, sanitizeWorkerValue(child, childKey)]));
  }
  return value;
}

export const jsonWorkerLogger: WorkerLogger = (entry) => {
  process.stdout.write(`${JSON.stringify(sanitizeWorkerValue(entry))}\n`);
};

export function workerLog(input: Omit<WorkerLogEntry, "timestamp">): WorkerLogEntry {
  return { timestamp: new Date().toISOString(), ...input };
}

export function sanitizedError(error: unknown): { message: string; code: string } {
  const message = sanitizeWorkerValue(error instanceof Error ? error.message : String(error));
  return {
    message: typeof message === "string" ? message : "Falha desconhecida",
    code: typeof error === "object" && error && "code" in error && typeof error.code === "string" ? error.code.slice(0, 80) : "WORKER_ERROR",
  };
}
