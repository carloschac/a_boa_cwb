import { beforeEach, describe, expect, it } from "vitest";
import {
  checkRateLimit,
  clearRateLimitsForTests,
} from "@/features/security/rate-limit";

describe("rate limit local de desenvolvimento", () => {
  beforeEach(clearRateLimitsForTests);

  it("bloqueia acima da política e isola identificadores", async () => {
    for (let index = 0; index < 10; index += 1)
      expect((await checkRateLimit("group-join", "guest", 100)).success).toBe(true);
    expect((await checkRateLimit("group-join", "guest", 100)).success).toBe(false);
    expect((await checkRateLimit("group-join", "other", 100)).success).toBe(true);
  });

  it("libera após a janela", async () => {
    for (let index = 0; index < 11; index += 1)
      await checkRateLimit("group-join", "guest", 100);
    expect((await checkRateLimit("group-join", "guest", 600_101)).success).toBe(true);
  });
});
