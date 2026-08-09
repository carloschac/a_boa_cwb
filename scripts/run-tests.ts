import { spawn } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";
import { guardedTestDatabaseEnvironment } from "../src/lib/db/test-database-mode";

dotenv.config({ path: ".env.local", quiet: true });

const guarded = guardedTestDatabaseEnvironment(process.env);
console.log(`TEST_DATABASE_NAME=${guarded.info.databaseName}`);
console.log(`ORIGINAL_DATABASE_REPLACED=${guarded.originalDatabaseName !== null}`);
console.log("PRODUCTION_DATABASE_BLOCKED=true");

const child = spawn(
  process.execPath,
  [path.resolve("node_modules/vitest/vitest.mjs"), ...process.argv.slice(2)],
  {
    cwd: process.cwd(),
    env: guarded.environment,
    stdio: "inherit",
    windowsHide: true,
  },
);

child.on("exit", (code, signal) => {
  process.exitCode = signal ? 1 : code ?? 1;
});
child.on("error", (error) => {
  throw error;
});
