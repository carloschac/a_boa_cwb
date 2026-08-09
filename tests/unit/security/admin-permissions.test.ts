import { afterEach, describe, expect, it, vi } from "vitest";
import {
  canAccessAdminIdentity,
  isAdminEmailAllowed,
} from "@/lib/auth/permissions";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("administrative allowlist", () => {
  it("fails closed in production when the allowlist is missing", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_EMAIL_ALLOWLIST", "");

    expect(isAdminEmailAllowed("admin@example.com")).toBe(false);
    expect(canAccessAdminIdentity("ADMIN", "admin@example.com")).toBe(false);
  });

  it("requires both the ADMIN role and a case-insensitive allowed email", () => {
    vi.stubEnv("ADMIN_EMAIL_ALLOWLIST", "Owner@Example.com, other@example.com");

    expect(canAccessAdminIdentity("ADMIN", "owner@example.com")).toBe(true);
    expect(canAccessAdminIdentity("USER", "owner@example.com")).toBe(false);
    expect(canAccessAdminIdentity("ADMIN", "outsider@example.com")).toBe(false);
  });
});
