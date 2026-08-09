import { describe, expect, it, vi } from "vitest";
import {
  assertSocialDatabaseSafety,
  assertSocialTestDatabase,
} from "@/features/discovery/social/safety";

const testUrl = "postgresql://user:secret@host.example/testdb";
const productionUrl = "postgresql://user:secret@host.example/neondb";

function client(input: {
  publicationMode?: "ALL_AS_DRAFT" | "AUTO_PUBLISH_FULLY_VERIFIED";
  autoPublishSources?: number;
} = {}) {
  return {
    discoverySettings: {
      findUnique: vi.fn().mockResolvedValue({ publicationMode: input.publicationMode ?? "ALL_AS_DRAFT" }),
    },
    agendaSource: {
      count: vi.fn().mockResolvedValue(input.autoPublishSources ?? 0),
    },
  };
}

function productionEnvironment(overrides: Record<string, string | undefined> = {}) {
  return {
    NODE_ENV: "production",
    DATABASE_URL: productionUrl,
    SOCIAL_PRODUCTION_DATABASE_NAME: "neondb",
    SOCIAL_OPERATIONS_ENABLED: "true",
    SOCIAL_MEDIA_STORAGE: "cloudinary",
    CLOUDINARY_CLOUD_NAME: "example-cloud",
    CLOUDINARY_API_KEY: "example-key",
    CLOUDINARY_API_SECRET: "example-secret",
    ...overrides,
  };
}

describe("social database safety", () => {
  it("allows testdb in test/dev", async () => {
    await expect(assertSocialDatabaseSafety({
      client: client(),
      operation: "WRITE",
      environment: { NODE_ENV: "test", DATABASE_URL: testUrl, TEST_DATABASE_URL: testUrl },
    })).resolves.toEqual({ mode: "TEST_DATABASE" });
  });

  it("refuses neondb in test/dev", () => {
    expect(() => assertSocialTestDatabase({ DATABASE_URL: productionUrl, TEST_DATABASE_URL: productionUrl }))
      .toThrow("banco principal");
  });

  it.each([undefined, "false"])("refuses production when kill-switch is %s", async (value) => {
    await expect(assertSocialDatabaseSafety({
      client: client(),
      operation: "WRITE",
      environment: productionEnvironment({ SOCIAL_OPERATIONS_ENABLED: value }),
    })).rejects.toThrow("SOCIAL_OPERATIONS_DISABLED");
  });

  it("refuses local storage in production", async () => {
    await expect(assertSocialDatabaseSafety({
      client: client(),
      operation: "STORAGE_WRITE",
      environment: productionEnvironment({ SOCIAL_MEDIA_STORAGE: "local" }),
    })).rejects.toThrow("SOCIAL_PRODUCTION_STORAGE_REQUIRED");
  });

  it("refuses incomplete Cloudinary configuration", async () => {
    await expect(assertSocialDatabaseSafety({
      client: client(),
      operation: "WRITE",
      environment: productionEnvironment({ CLOUDINARY_API_SECRET: undefined }),
    })).rejects.toThrow("SOCIAL_PRODUCTION_STORAGE_INCOMPLETE");
  });

  it("allows guarded production with Cloudinary and ALL_AS_DRAFT", async () => {
    await expect(assertSocialDatabaseSafety({
      client: client(),
      operation: "WRITE",
      environment: productionEnvironment(),
    })).resolves.toEqual({ mode: "PRODUCTION_GUARDED" });
  });

  it("refuses AUTO_PUBLISH policy", async () => {
    await expect(assertSocialDatabaseSafety({
      client: client({ publicationMode: "AUTO_PUBLISH_FULLY_VERIFIED" }),
      operation: "WRITE",
      environment: productionEnvironment(),
    })).rejects.toThrow("SOCIAL_PUBLICATION_POLICY_BLOCKED");
  });

  it("refuses any source with auto publish enabled", async () => {
    await expect(assertSocialDatabaseSafety({
      client: client({ autoPublishSources: 1 }),
      operation: "WRITE",
      environment: productionEnvironment(),
    })).rejects.toThrow("SOCIAL_AUTO_PUBLISH_BLOCKED");
  });

  it("allows administrative reads while operations are disabled", async () => {
    const database = client();
    await expect(assertSocialDatabaseSafety({
      client: database,
      operation: "READ",
      environment: productionEnvironment({ SOCIAL_OPERATIONS_ENABLED: "false" }),
    })).resolves.toEqual({ mode: "READ_ONLY" });
    expect(database.discoverySettings.findUnique).not.toHaveBeenCalled();
    expect(database.agendaSource.count).not.toHaveBeenCalled();
  });
});
