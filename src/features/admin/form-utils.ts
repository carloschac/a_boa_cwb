import { z } from "zod";

export function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

export function optionalText(formData: FormData, key: string) {
  const value = text(formData, key);
  return value || undefined;
}

export function optionalNumber(formData: FormData, key: string) {
  const value = optionalText(formData, key);
  return value === undefined ? undefined : Number(value.replace(",", "."));
}

export function checked(formData: FormData, key: string) {
  return formData.get(key) === "on" || formData.get(key) === "true";
}

export function weightedTags(formData: FormData) {
  const tags: Array<{ tagId: string; weight: number }> = [];
  for (const [key] of formData.entries()) {
    if (!key.startsWith("tag:")) continue;
    const tagId = key.slice(4);
    tags.push({ tagId, weight: Number(formData.get(`weight:${tagId}`) ?? 1) });
  }
  return tags;
}

export function actionError(error: unknown) {
  if (error instanceof z.ZodError)
    return error.issues[0]?.message ?? "Dados invalidos";
  if (error instanceof Error && error.message.includes("Unique constraint"))
    return "Slug ja cadastrado";
  return "Nao foi possivel concluir a operacao";
}

export function withMessage(
  path: string,
  type: "success" | "error" | "warning",
  message: string,
) {
  const params = new URLSearchParams({ [type]: message });
  return `${path}?${params.toString()}`;
}
