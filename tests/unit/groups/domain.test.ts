import { describe, expect, it } from "vitest";
import {
  generateSecretToken,
  groupSessionInputSchema,
  hashParticipantToken,
  sanitizeDisplayName,
  selectUniformWinner,
} from "@/features/groups/domain";

describe("group domain", () => {
  it("gera token imprevisível e armazena hash distinto", () => {
    const first = generateSecretToken();
    const second = generateSecretToken();
    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThanOrEqual(40);
    expect(hashParticipantToken(first)).not.toContain(first);
  });

  it("sanitiza nome e rejeita HTML", () => {
    expect(sanitizeDisplayName("  Ana   Maria ")).toBe("Ana Maria");
    expect(() => sanitizeDisplayName("<script>")).toThrow();
    expect(() => sanitizeDisplayName("   ")).toThrow();
  });

  it("exige entre duas e vinte opções", () => {
    const base = {
      title: "Sexta",
      allowGuestVoting: true,
      allowVeto: false,
      maxVotesPerParticipant: 3,
    };
    expect(groupSessionInputSchema.safeParse({ ...base, venueIds: ["1"] }).success).toBe(false);
    expect(groupSessionInputSchema.safeParse({ ...base, venueIds: ["1", "2"] }).success).toBe(true);
  });

  it("permite injetar aleatoriedade determinística", () => {
    expect(selectUniformWinner(["a", "b", "c"], () => 1)).toBe("b");
    expect(() => selectUniformWinner(["a"], () => 0)).toThrow(/duas opções/);
    expect(() => selectUniformWinner(["a", "b"], () => 3)).toThrow(/índice inválido/);
  });

  it("representa seleção uniforme por todos os índices", () => {
    const options = ["a", "b", "c"];
    expect(options.map((_, index) => selectUniformWinner(options, () => index))).toEqual(options);
  });
});
