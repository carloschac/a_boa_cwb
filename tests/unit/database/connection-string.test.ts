import { describe, expect, it } from "vitest";
import { normalizeDatabaseUrl } from "@/lib/db/connection-string";

describe("database connection string", () => {
  it.each(["prefer", "require", "verify-ca"])(
    "uses explicit verify-full instead of %s",
    (mode) => {
      const result = normalizeDatabaseUrl(
        `postgresql://user:secret@example.com/db?sslmode=${mode}`,
      );
      expect(new URL(result).searchParams.get("sslmode")).toBe("verify-full");
    },
  );
  it("preserves an explicit verify-full mode", () => {
    const value = "postgresql://user:secret@example.com/db?sslmode=verify-full";
    expect(normalizeDatabaseUrl(value)).toBe(value);
  });
});
