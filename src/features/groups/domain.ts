import { createHash, randomBytes, randomInt } from "node:crypto";
import { z } from "zod";

export const groupSessionInputSchema = z.object({
  title: z.string().trim().min(3).max(80),
  venueIds: z.array(z.string().min(1)).min(2).max(20),
  allowGuestVoting: z.boolean(),
  allowVeto: z.boolean(),
  maxVotesPerParticipant: z.coerce.number().int().min(1).max(20),
});

export const guestNameSchema = z
  .string()
  .trim()
  .min(1, "Informe seu nome")
  .max(40, "Use no máximo 40 caracteres")
  .refine((value) => !/[<>]/.test(value), "Nome inválido");

export function generateSecretToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function hashParticipantToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function selectUniformWinner<T>(
  options: readonly T[],
  randomIndex: (maximum: number) => number = (maximum) => randomInt(maximum),
) {
  if (options.length < 2) throw new Error("São necessárias pelo menos duas opções elegíveis");
  const index = randomIndex(options.length);
  if (!Number.isInteger(index) || index < 0 || index >= options.length)
    throw new Error("Gerador aleatório retornou índice inválido");
  return options[index]!;
}

export function sanitizeDisplayName(value: unknown) {
  return guestNameSchema.parse(String(value ?? "")).replace(/\s+/g, " ");
}
