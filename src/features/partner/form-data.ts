import {
  checked,
  optionalNumber,
  optionalText,
  text,
  weightedTags,
} from "@/features/admin/form-utils";
export function draftInput(formData: FormData) {
  return {
    title: text(formData, "title"),
    description: optionalText(formData, "description"),
    startLocal: text(formData, "startLocal"),
    endLocal: optionalText(formData, "endLocal"),
    lastEntryLocal: optionalText(formData, "lastEntryLocal"),
    hasOpenBar: checked(formData, "hasOpenBar"),
    openBarDescription: optionalText(formData, "openBarDescription"),
    openBarStartLocal: optionalText(formData, "openBarStartLocal"),
    openBarEndLocal: optionalText(formData, "openBarEndLocal"),
    timezone: text(formData, "timezone") || "America/Sao_Paulo",
    priceMin: optionalNumber(formData, "priceMin"),
    priceMax: optionalNumber(formData, "priceMax"),
    isFree: checked(formData, "isFree"),
    externalUrl: optionalText(formData, "externalUrl"),
    sourceUrl: optionalText(formData, "sourceUrl"),
    partnerNotes: optionalText(formData, "partnerNotes"),
    tags: weightedTags(formData),
  };
}
