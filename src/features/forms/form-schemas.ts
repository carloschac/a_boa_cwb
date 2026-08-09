import { z } from "zod";
import { fromZonedTime } from "date-fns-tz";

const optionalText = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres`);
const optionalHttps = z.union([z.literal(""), z.url("Informe uma URL válida").startsWith("https://", "Informe uma URL HTTPS")]);
const optionalNumber = z.union([z.literal(""), z.string().regex(/^\d+(?:[.,]\d+)?$/, "Informe um número válido")]);
const localDate = z.string().datetime({ local: true, message: "Informe uma data e horário válidos" });
const optionalLocalDate = z.union([z.literal(""), localDate]);
const slug = z.string().trim().min(2, "Informe o slug").max(120, "O slug é muito longo").regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letras minúsculas, números e hifens");

export const tagSelectionSchema = z.record(z.string(), z.object({ selected: z.boolean(), weight: z.string().regex(/^\d+$/, "Informe um peso inteiro") }));

export const baseVenueSchema = z.object({
  name: z.string(), slug: z.string(), description: z.string(), cityId: z.string(), neighborhoodId: z.string(), categoryId: z.string(), brandId: z.string(), branchName: z.string(), addressLine: z.string(), postalCode: z.string(), externalUrl: z.string(), latitude: z.string(), longitude: z.string(), priceLevel: z.string(), status: z.string(), tags: tagSelectionSchema,
});

export const venueDraftSchema = baseVenueSchema.extend({
  name: optionalText(120), slug: z.union([z.literal(""), slug]), description: optionalText(5000), branchName: optionalText(120), addressLine: optionalText(240), postalCode: z.union([z.literal(""), z.string().regex(/^\d{5}-?\d{3}$/, "Informe um CEP válido")]), externalUrl: optionalHttps, latitude: optionalNumber, longitude: optionalNumber,
});

export const venueCompletionSchema = venueDraftSchema.extend({
  name: z.string().trim().min(2, "Informe o nome do estabelecimento").max(120),
  slug,
  cityId: z.string().min(1, "Selecione a cidade do estabelecimento"),
  neighborhoodId: z.string().min(1, "Selecione o bairro do estabelecimento"),
  addressLine: z.string().trim().min(3, "Informe o endereço do estabelecimento").max(240),
  status: z.enum(["DRAFT", "PUBLISHED", "INACTIVE", "ARCHIVED"]),
}).superRefine((value, ctx) => {
  if (value.brandId && !value.branchName.trim()) ctx.addIssue({ code: "custom", path: ["branchName"], message: "Informe o nome da unidade" });
});

export const baseEventSchema = z.object({
  venueId: z.string(), title: z.string(), slug: z.string(), description: z.string(), startLocal: z.string(), lastEntryLocal: z.string(), endLocal: z.string(), timezone: z.string(), priceMin: z.string(), priceMax: z.string(), isFree: z.boolean(), hasOpenBar: z.boolean(), openBarDescription: z.string(), openBarStartLocal: z.string(), openBarEndLocal: z.string(), externalUrl: z.string(), sourceUrl: z.string().optional().default(""), partnerNotes: z.string().optional().default(""), status: z.string().optional().default("DRAFT"), primarySourceId: z.string().optional().default(""), tags: tagSelectionSchema,
});

export const eventDraftSchema = baseEventSchema.extend({
  title: optionalText(200), slug: z.union([z.literal(""), slug]), description: optionalText(10_000), startLocal: optionalLocalDate, lastEntryLocal: optionalLocalDate, endLocal: optionalLocalDate, timezone: optionalText(80), priceMin: optionalNumber, priceMax: optionalNumber, openBarDescription: optionalText(2000), openBarStartLocal: optionalLocalDate, openBarEndLocal: optionalLocalDate, externalUrl: optionalHttps, sourceUrl: optionalHttps, partnerNotes: optionalText(4000),
});

export const eventSubmissionSchema = eventDraftSchema.extend({
  venueId: z.string().min(1, "Selecione o estabelecimento"),
  title: z.string().trim().min(2, "Informe o título do evento").max(200),
  slug,
  startLocal: localDate,
  timezone: z.string().trim().min(1, "Informe o timezone").max(80),
  status: z.enum(["DRAFT", "PENDING_REVIEW", "PUBLISHED", "CANCELLED", "EXPIRED", "ARCHIVED"]),
}).superRefine(validateEventRelations);

export const partnerEventSubmissionSchema = eventDraftSchema.extend({
  title: z.string().trim().min(2, "Informe o título do evento").max(200),
  startLocal: localDate,
  timezone: z.string().trim().min(1, "Informe o timezone").max(80),
}).superRefine(validateEventRelations);

function decimal(value: string) { return value ? Number(value.replace(",", ".")) : undefined; }
function validateEventRelations(value: z.infer<typeof eventDraftSchema>, ctx: z.RefinementCtx) {
  const start = value.startLocal ? fromZonedTime(value.startLocal, value.timezone) : null;
  const end = value.endLocal ? fromZonedTime(value.endLocal, value.timezone) : null;
  const last = value.lastEntryLocal ? fromZonedTime(value.lastEntryLocal, value.timezone) : null;
  const openStart = value.openBarStartLocal ? fromZonedTime(value.openBarStartLocal, value.timezone) : null;
  const openEnd = value.openBarEndLocal ? fromZonedTime(value.openBarEndLocal, value.timezone) : null;
  if (start && end && end <= start) ctx.addIssue({ code: "custom", path: ["endLocal"], message: "O encerramento deve ocorrer depois da abertura" });
  if (start && last && last <= start) ctx.addIssue({ code: "custom", path: ["lastEntryLocal"], message: "O limite de entrada deve ocorrer depois da abertura" });
  if (end && last && last > end) ctx.addIssue({ code: "custom", path: ["lastEntryLocal"], message: "O limite de entrada não pode ocorrer depois do encerramento" });
  if (value.isFree && (decimal(value.priceMin) || decimal(value.priceMax))) ctx.addIssue({ code: "custom", path: ["priceMin"], message: "Um evento gratuito não pode ter preços" });
  if (decimal(value.priceMin) !== undefined && decimal(value.priceMax) !== undefined && decimal(value.priceMax)! < decimal(value.priceMin)!) ctx.addIssue({ code: "custom", path: ["priceMax"], message: "O preço máximo não pode ser menor que o preço mínimo" });
  if (value.hasOpenBar && openStart && openEnd && openEnd <= openStart) ctx.addIssue({ code: "custom", path: ["openBarEndLocal"], message: "O fim do open bar deve ocorrer depois do início" });
  if (value.hasOpenBar && start && openStart && openStart < start) ctx.addIssue({ code: "custom", path: ["openBarStartLocal"], message: "O open bar não pode começar antes do evento" });
  if (value.hasOpenBar && end && openEnd && openEnd > end) ctx.addIssue({ code: "custom", path: ["openBarEndLocal"], message: "O open bar não pode terminar depois do evento" });
}

export const brandDraftSchema = z.object({ name: optionalText(120), slug: z.union([z.literal(""), slug]), description: optionalText(5000), websiteUrl: optionalHttps, status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]) });
export const brandCompletionSchema = brandDraftSchema.extend({ name: z.string().trim().min(2, "Informe o nome da marca").max(120), slug });

export const sourceDraftSchema = z.object({ venueId: z.string(), name: optionalText(120), type: z.enum(["ADMIN_MANUAL", "VENUE_MANUAL"]), sourceUrl: optionalHttps, defaultConfidence: z.union([z.literal(""), z.string().regex(/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/, "Informe uma confiança entre 0 e 1")]), lastVerifiedAt: optionalLocalDate, status: z.enum(["ACTIVE", "PAUSED", "DISABLED"]) });
export const sourceCompletionSchema = sourceDraftSchema.extend({ name: z.string().trim().min(2, "Informe o nome da fonte").max(120), defaultConfidence: z.string().min(1, "Informe a confiança padrão") });

export type VenueFormValues = z.input<typeof venueCompletionSchema>;
export type EventFormValues = z.input<typeof eventSubmissionSchema>;
export type PartnerEventFormValues = z.input<typeof partnerEventSubmissionSchema>;
export type BrandFormValues = z.input<typeof brandCompletionSchema>;
export type SourceFormValues = z.input<typeof sourceCompletionSchema>;

export function selectedTags(tags: Record<string, { selected: boolean; weight: string }>) { return Object.entries(tags).filter(([, value]) => value.selected).map(([tagId, value]) => ({ tagId, weight: Number(value.weight) })); }
