import { describe, expect, it } from "vitest";
import { canAccessAdmin, isAdmin } from "@/lib/auth/permissions";

describe("admin permissions", () => {
  it("allows administrators", () => {
    expect(isAdmin("ADMIN")).toBe(true);
    expect(canAccessAdmin("ADMIN")).toBe(true);
  });

  it("denies regular and anonymous users", () => {
    expect(canAccessAdmin("USER")).toBe(false);
    expect(canAccessAdmin(undefined)).toBe(false);
  });
});
