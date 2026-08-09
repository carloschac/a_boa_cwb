import dotenv from "dotenv";
import { defineConfig, devices } from "@playwright/test";
import { guardedTestDatabaseEnvironment } from "./src/lib/db/test-database-mode";

dotenv.config({ path: ".env.local", quiet: true });
const guardedDatabase = guardedTestDatabaseEnvironment(process.env);
const testDatabaseUrl = guardedDatabase.environment.TEST_DATABASE_URL;
const e2ePort = process.env.E2E_PORT ?? "3000";
const e2eBaseUrl = `http://localhost:${e2ePort}`;
const e2eSessionSecret =
  process.env.E2E_SESSION_SECRET ??
  "a-boa-cwb-e2e-local-secret-at-least-32-chars";

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: e2eBaseUrl,
    trace: "retain-on-failure",
    extraHTTPHeaders: { "x-e2e-secret": e2eSessionSecret },
  },
  webServer: process.env.E2E_REUSE_SERVER === "1" ? undefined : {
    command: `npm.cmd run dev -- -p ${e2ePort}`,
    url: e2eBaseUrl,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      E2E_TEST_MODE: "1",
      DEV_TEST_MODE: "1",
      E2E_TEST_NOW: "2027-06-15T23:30:00.000Z",
      DATABASE_URL: testDatabaseUrl!,
      TEST_DATABASE_URL: testDatabaseUrl!,
      E2E_SESSION_SECRET: e2eSessionSecret,
      SOCIAL_MEDIA_STORAGE: "local",
      SOCIAL_IMPORT_STORAGE_DIR: "data/social-imports",
    },
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
