import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { normalizeDatabaseUrl } from "../src/lib/db/connection-string";
import { runWorker } from "../src/features/worker/runner";
import { resolveWorkerDatabase } from "../src/features/worker/safety";
import type { WorkerJob } from "../src/features/worker/types";

dotenv.config({ path: [".env.local", ".env"], quiet: true });

const args = process.argv.slice(2);
const job = args.find((arg) => !arg.startsWith("--")) as WorkerJob | undefined;
if (!job || !["discovery", "retention", "all"].includes(job)) {
  throw new Error("Uso: npm run worker -- discovery|retention|all [--dry-run]");
}
const dryRun = args.includes("--dry-run");
const database = resolveWorkerDatabase(process.env);
const environment = {
  ...process.env,
  DATABASE_URL: database.databaseUrl,
  ...(!database.production ? { TEST_DATABASE_URL: database.databaseUrl } : {}),
  WORKER_ALLOW_ANTHROPIC: "false",
  ALLOW_REAL_ANTHROPIC: "0",
  CONFIRM_SINGLE_ANTHROPIC_CALL: "0",
};
const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: normalizeDatabaseUrl(database.databaseUrl) }) });

runWorker({ client, job, dryRun, environment, databaseUrl: database.databaseUrl, databaseName: database.databaseName })
  .then((result) => {
    if (result.status === "FAILED") process.exitCode = 1;
  })
  .catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : "Worker falhou"}\n`);
    process.exitCode = 1;
  })
  .finally(async () => client.$disconnect());
