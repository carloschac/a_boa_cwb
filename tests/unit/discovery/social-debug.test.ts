import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { buildSocialDebugText, isSocialDebugEnabled } from "@/features/discovery/social/debug";

describe("social debug safeguards", () => {
  it("is available in development/test and always disabled in production", () => {
    expect(isSocialDebugEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(isSocialDebugEnabled({ NODE_ENV: "test" })).toBe(true);
    expect(isSocialDebugEnabled({ NODE_ENV: "production", DEV_TEST_MODE: "1" })).toBe(false);
  });

  it("redacts secrets, credentials, connections and image payloads", () => {
    const text = buildSocialDebugText({ apiKey: "sk-ant-secret", nested: { password: "password-value", sessionToken: "session-value", authorization: "Bearer token-value", databaseUrl: "postgresql://user:pass@host/db", safe: "ok" }, image: "data:image/png;base64,AAAA" });
    expect(text).toContain('"safe": "ok"');
    for (const secret of ["sk-ant-secret", "password-value", "session-value", "token-value", "user:pass", "AAAA"]) expect(text).not.toContain(secret);
  });

  it("keeps the social admin source free of common mojibake markers", () => {
    const files = [
      ...typescriptFiles("src/app/admin/coleta/social"),
      ...typescriptFiles("src/features/discovery/social"),
      ...typescriptFiles("src/components/admin").filter((file) => file.includes("social-") || file.endsWith("admin-nav.tsx")),
    ];
    const invalid = files.filter((file) => /Ã|Â|â€¦|â€”/.test(readFileSync(file, "utf8")));
    expect(invalid).toEqual([]);
  });
});

function typescriptFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const file = path.join(directory, name);
    return statSync(file).isDirectory() ? typescriptFiles(file) : /\.tsx?$/.test(file) ? [file] : [];
  });
}
