import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { mapWithConcurrency } from "@/features/worker/discovery-job";
import type { WorkerLock } from "@/features/worker/lock";
import { sanitizeWorkerValue } from "@/features/worker/logging";
import { runWorker } from "@/features/worker/runner";
import { isSourceDue, nextEligibleCollection } from "@/features/worker/scheduling";
import { resolveWorkerDatabase } from "@/features/worker/safety";

const now = new Date("2026-08-16T12:00:00.000Z");

describe("worker scheduling", () => {
  it("selects an active overdue source", () => {
    const source = { status: "ACTIVE" as const, crawlFrequency: "DAILY" as const, lastSuccessfulRunAt: new Date("2026-08-15T11:59:59Z"), lastFailedRunAt: null };
    expect(isSourceDue(source, now)).toBe(true);
    expect(nextEligibleCollection(source)?.toISOString()).toBe("2026-08-16T11:59:59.000Z");
  });

  it("skips a source that is not due, manual, or disabled", () => {
    expect(isSourceDue({ status: "ACTIVE", crawlFrequency: "DAILY", lastSuccessfulRunAt: new Date("2026-08-16T11:00:00Z"), lastFailedRunAt: null }, now)).toBe(false);
    expect(isSourceDue({ status: "ACTIVE", crawlFrequency: "MANUAL", lastSuccessfulRunAt: null, lastFailedRunAt: null }, now)).toBe(false);
    expect(isSourceDue({ status: "DISABLED", crawlFrequency: "DAILY", lastSuccessfulRunAt: null, lastFailedRunAt: null }, now)).toBe(false);
  });

  it("uses the latest success or failure as the scheduling baseline", () => {
    const next = nextEligibleCollection({ status: "ACTIVE", crawlFrequency: "WEEKLY", lastSuccessfulRunAt: new Date("2026-08-01T00:00:00Z"), lastFailedRunAt: new Date("2026-08-10T00:00:00Z") });
    expect(next?.toISOString()).toBe("2026-08-17T00:00:00.000Z");
  });
});

describe("worker guards and lock", () => {
  it("requires testdb outside production and refuses neondb", () => {
    expect(resolveWorkerDatabase({ TEST_DATABASE_URL: "postgresql://x:x@localhost/testdb" }).databaseName).toBe("testdb");
    expect(() => resolveWorkerDatabase({ TEST_DATABASE_URL: "postgresql://x:x@localhost/neondb" })).toThrow("testdb");
  });

  it("does not process when another instance owns the advisory lock", async () => {
    const lock: WorkerLock = { acquire: vi.fn().mockResolvedValue(false), release: vi.fn().mockResolvedValue(undefined), close: vi.fn().mockResolvedValue(undefined) };
    const client = {} as PrismaClient;
    const result = await runWorker({ client, job: "discovery", dryRun: true, environment: {}, databaseUrl: "postgresql://x:x@localhost/testdb", databaseName: "testdb", lock, log: vi.fn(), now });
    expect(result.status).toBe("SKIPPED");
    expect(lock.release).not.toHaveBeenCalled();
  });
});

describe("worker utilities", () => {
  it("caps concurrency", async () => {
    let active = 0;
    let maximum = 0;
    const result = await mapWithConcurrency([1, 2, 3, 4, 5], 2, async (value) => {
      active++;
      maximum = Math.max(maximum, active);
      await Promise.resolve();
      active--;
      return value * 2;
    });
    expect(result).toEqual([2, 4, 6, 8, 10]);
    expect(maximum).toBe(2);
  });

  it("sanitizes structured logs", () => {
    const safe = sanitizeWorkerValue({ DATABASE_URL: "postgresql://user:password@host/neondb", apiKey: "secret-value", message: "token=abc" });
    expect(JSON.stringify(safe)).not.toContain("password@host");
    expect(JSON.stringify(safe)).not.toContain("secret-value");
    expect(JSON.stringify(safe)).not.toContain("token=abc");
  });
});
