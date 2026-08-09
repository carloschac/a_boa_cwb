import { describe, expect, it } from "vitest";
import { venueBrandSchema } from "@/features/catalog/validation";

describe("venue brand validation", () => {
  const base = {
    name: "Janela Bar",
    slug: "janela-bar",
    websiteUrl: "https://janelabar.com.br/",
    status: "ACTIVE" as const,
  };

  it("accepts the minimal active brand", () => {
    expect(venueBrandSchema.parse(base)).toEqual(base);
  });

  it("supports editing and archiving without affecting venue data", () => {
    expect(
      venueBrandSchema.parse({
        ...base,
        description: "Rede com unidades independentes.",
        status: "ARCHIVED",
      }),
    ).toMatchObject({ status: "ARCHIVED" });
  });

  it("requires a normalized slug and HTTPS website", () => {
    expect(() => venueBrandSchema.parse({ ...base, slug: "Janela Bar" })).toThrow();
    expect(() =>
      venueBrandSchema.parse({ ...base, websiteUrl: "http://example.com" }),
    ).toThrow();
  });
});
