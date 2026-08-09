import { describe, expect, it } from "vitest";
import {
  guardedTestDatabaseEnvironment,
  safeTestDatabaseInfo,
} from "@/lib/db/test-database-mode";

describe("dev:test database guard", () => {
  it("accepts an isolated PostgreSQL database without exposing credentials", () => {
    expect(safeTestDatabaseInfo("postgresql://user:secret@host.example/testdb?sslmode=require"))
      .toEqual({ databaseName: "testdb", environment: "development-test", testMode: true });
  });

  it("refuses the main neondb database", () => {
    expect(() => safeTestDatabaseInfo("postgresql://user:secret@host.example/neondb"))
      .toThrow("deve apontar para testdb");
  });

  it("refuses another non-test database", () => {
    expect(() => safeTestDatabaseInfo("postgresql://user:secret@host.example/staging"))
      .toThrow("deve apontar para testdb");
  });

  it("replaces DATABASE_URL and disables external AI", () => {
    const testUrl = "postgresql://user:secret@host.example/testdb?sslmode=require";
    const result = guardedTestDatabaseEnvironment({
      DATABASE_URL: "postgresql://user:secret@host.example/neondb?sslmode=require",
      TEST_DATABASE_URL: testUrl,
      ALLOW_REAL_ANTHROPIC: "1",
    });
    expect(result.originalDatabaseName).toBe("neondb");
    expect(result.environment.DATABASE_URL).toBe(testUrl);
    expect(result.environment.TEST_DATABASE_URL).toBe(testUrl);
    expect(result.environment.ALLOW_REAL_ANTHROPIC).toBe("0");
  });

  it("refuses execution without TEST_DATABASE_URL", () => {
    expect(() => guardedTestDatabaseEnvironment({ DATABASE_URL: "postgresql://u:p@host/neondb" }))
      .toThrow("TEST_DATABASE_URL é obrigatória");
  });
});
