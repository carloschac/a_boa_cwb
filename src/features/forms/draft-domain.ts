import { z } from "zod";
import { formDraftTypes } from "./types";

export const FORM_DRAFT_TTL_DAYS = 30;
export const FORM_DRAFT_MAX_BYTES = 200_000;

export const formDraftInputSchema = z
  .object({
    draftId: z.string().min(1).optional(),
    formType: z.enum(formDraftTypes),
    targetEntityId: z.string().min(1).nullable().optional(),
    payload: z.record(z.string(), z.unknown()),
    version: z.number().int().positive().optional(),
  })
  .superRefine((input, ctx) => {
    if (JSON.stringify(input.payload).length > FORM_DRAFT_MAX_BYTES)
      ctx.addIssue({
        code: "custom",
        path: ["payload"],
        message: "O rascunho excede o tamanho permitido",
      });
    if (input.draftId && input.version === undefined)
      ctx.addIssue({
        code: "custom",
        path: ["version"],
        message: "A versão é obrigatória ao atualizar um rascunho",
      });
  });

export function draftExpiry(now = new Date()) {
  return new Date(now.getTime() + FORM_DRAFT_TTL_DAYS * 86_400_000);
}

export function localDraftKey(
  userId: string,
  formType: string,
  targetEntityId?: string | null,
) {
  return `a-boa-cwb:form-draft:${userId}:${formType}:${targetEntityId ?? "new"}`;
}
