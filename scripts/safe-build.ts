import { spawn } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local", quiet: true });

const environment = {
  ...process.env,
  DATABASE_URL: "postgresql://build_guard:build_guard@127.0.0.1:1/build_guard",
  USE_TEST_DATABASE: "0",
  DEV_TEST_MODE: "0",
  E2E_TEST_MODE: "0",
  ALLOW_REAL_ANTHROPIC: "0",
  CONFIRM_SINGLE_ANTHROPIC_CALL: "0",
};
delete environment.TEST_DATABASE_URL;

console.log("BUILD_DATABASE_MODE=LOCAL_UNREACHABLE_GUARD");
console.log("REMOTE_DATABASE_BLOCKED=true");

const child = spawn(
  process.execPath,
  [path.resolve("node_modules/next/dist/bin/next"), "build", ...process.argv.slice(2)],
  {
    cwd: process.cwd(),
    env: environment,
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
