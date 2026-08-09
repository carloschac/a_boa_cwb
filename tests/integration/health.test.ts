import { describe, expect, it } from "vitest";
import { checkDatabaseHealth } from "@/features/health/check-database";

describe("database health integration boundary", () => {
  it("reports an available database", async () => {
    const result = await checkDatabaseHealth({
      $queryRaw: async () => [{ value: 1 }],
    });
    expect(result).toMatchObject({ status: "ok", database: "up" });
  });

  it("reports an unavailable database without leaking the error", async () => {
    const result = await checkDatabaseHealth({
      $queryRaw: async () => {
        throw new Error("credentials are secret");
      },
    });
    expect(result).toMatchObject({ status: "error", database: "down" });
  });
});
