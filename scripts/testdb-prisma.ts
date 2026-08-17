import { spawn } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";
import { guardedTestDatabaseEnvironment } from "../src/lib/db/test-database-mode";

dotenv.config({ path: ".env.local", quiet: true });
const operation = process.argv[2];
const allowed: Record<string, string[]> = {
  status: ["migrate", "status"],
  deploy: ["migrate", "deploy"],
};
if (!operation || !allowed[operation]) throw new Error("Use status ou deploy");
const guarded = guardedTestDatabaseEnvironment(process.env);
console.log(`TEST_DATABASE_NAME=${guarded.info.databaseName}`);
console.log("PRODUCTION_DATABASE_BLOCKED=true");
const executable = path.resolve("node_modules/prisma/build/index.js");
const child = spawn(process.execPath, [executable, ...allowed[operation]], { cwd: process.cwd(), env: guarded.environment, stdio: "inherit", windowsHide: true });
child.on("exit", (code, signal) => { process.exitCode = signal ? 1 : code ?? 1; });
child.on("error", (error) => { throw error; });
