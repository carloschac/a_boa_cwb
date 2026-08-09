import { spawn } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";
import { guardedTestDatabaseEnvironment } from "../src/lib/db/test-database-mode";

dotenv.config({ path: ".env.local", quiet: true });
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) throw new Error("TEST_DATABASE_URL é obrigatória para dev:test");
const guarded = guardedTestDatabaseEnvironment(process.env);
console.log(`DATABASE_NAME=${guarded.info.databaseName}`);
console.log(`ENVIRONMENT=${guarded.info.environment}`);
console.log(`ORIGINAL_DATABASE_REPLACED=${guarded.originalDatabaseName !== null}`);
console.log("DEV_TEST_MODE: aplicação conectada ao banco isolado de testes.");
const child = spawn(process.execPath, [path.resolve("node_modules/next/dist/bin/next"), "dev", ...process.argv.slice(2)], {
  cwd: process.cwd(),
  env: guarded.environment,
  stdio: "inherit",
  windowsHide: true,
});
child.on("exit", (code, signal) => process.exitCode = signal ? 1 : code ?? 1);
child.on("error", (error) => { throw error; });
