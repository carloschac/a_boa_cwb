import { describe, expect, it } from "vitest";
import { safeExternalUrl } from "@/features/external-links/safe-url";
describe("external destination safety", () => {
  it("accepts HTTPS", () =>
    expect(safeExternalUrl("https://example.com/ingresso")?.hostname).toBe(
      "example.com",
    ));
  it.each(["javascript:alert(1)", "http://example.com", "not-a-url"])(
    "rejects unsafe destination %s",
    (value) => expect(safeExternalUrl(value)).toBeNull(),
  );
});
