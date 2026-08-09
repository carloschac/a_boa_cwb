import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { assertDistinctSocialCarouselImages } from "@/features/discovery/social/service";

function image(originalFileName: string, bytes: string) {
  return {
    originalFileName,
    contentHash: createHash("sha256").update(Buffer.from(bytes)).digest("hex"),
  };
}

describe("social carousel duplicate protection", () => {
  it("rejects the same file twice", () => {
    const same = image("slide.png", "same binary content");
    expect(() => assertDistinctSocialCarouselImages([same, same])).toThrow("O carrossel contém imagens duplicadas");
  });

  it("rejects different names with identical bytes", () => {
    expect(() => assertDistinctSocialCarouselImages([
      image("weekly.png", "same binary content"),
      image("detail.png", "same binary content"),
    ])).toThrow("O carrossel contém imagens duplicadas");
  });

  it("accepts images with genuinely different bytes", () => {
    expect(() => assertDistinctSocialCarouselImages([
      image("weekly.png", "weekly binary content"),
      image("detail.png", "detail binary content"),
    ])).not.toThrow();
  });
});
