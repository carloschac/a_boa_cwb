import { z } from "zod";
import { fromZonedTime } from "date-fns-tz";
import { weightedTagSchema } from "@/features/catalog/validation";

const evidenceItem = z
  .string()
  .trim()
  .min(5)
  .max(1000)
  .refine(
    (value) => !/^https?:\/\//i.test(value) || value.startsWith("https://"),
    "Links de evidência devem usar HTTPS",
  );
export const claimSchema = z.object({
  venueId: z.string().min(1),
  relationshipType: z.string().trim().min(2).max(80),
  justification: z.string().trim().min(20).max(4000),
  evidence: z.array(evidenceItem).min(1).max(10),
});
export const partnerDraftSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(10_000).optional(),
    startLocal: z.string().datetime({ local: true }),
    endLocal: z.string().datetime({ local: true }).optional(),
    lastEntryLocal: z.string().datetime({ local: true }).optional(),
    hasOpenBar: z.boolean().default(false),
    openBarDescription: z.string().trim().max(2000).optional(),
    openBarStartLocal: z.string().datetime({ local: true }).optional(),
    openBarEndLocal: z.string().datetime({ local: true }).optional(),
    timezone: z.string().trim().min(1).max(80).default("America/Sao_Paulo"),
    priceMin: z.number().nonnegative().optional(),
    priceMax: z.number().nonnegative().optional(),
    isFree: z.boolean(),
    externalUrl: z.url().startsWith("https://").optional(),
    sourceUrl: z.url().startsWith("https://").optional(),
    partnerNotes: z.string().trim().max(4000).optional(),
    tags: z.array(weightedTagSchema).max(40),
  })
  .refine((i) => !i.isFree || (!i.priceMin && !i.priceMax), {
    message: "Evento gratuito não pode ter preço",
    path: ["priceMin"],
  })
  .refine(
    (i) =>
      i.priceMin === undefined ||
      i.priceMax === undefined ||
      i.priceMax >= i.priceMin,
    { message: "Preço máximo inválido", path: ["priceMax"] },
  )
  .refine(
    (i) =>
      !i.endLocal ||
      fromZonedTime(i.endLocal, i.timezone) >
        fromZonedTime(i.startLocal, i.timezone),
    { message: "Data final deve ser posterior", path: ["endLocal"] },
  )
  .superRefine((i, ctx) => {
    const start = fromZonedTime(i.startLocal, i.timezone);
    const end = i.endLocal ? fromZonedTime(i.endLocal, i.timezone) : null;
    const lastEntry = i.lastEntryLocal
      ? fromZonedTime(i.lastEntryLocal, i.timezone)
      : null;
    const openBarStart = i.openBarStartLocal
      ? fromZonedTime(i.openBarStartLocal, i.timezone)
      : null;
    const openBarEnd = i.openBarEndLocal
      ? fromZonedTime(i.openBarEndLocal, i.timezone)
      : null;

    if (lastEntry && lastEntry <= start)
      ctx.addIssue({ code: "custom", path: ["lastEntryLocal"], message: "O limite de entrada deve ser posterior à abertura" });
    if (lastEntry && end && lastEntry > end)
      ctx.addIssue({ code: "custom", path: ["lastEntryLocal"], message: "O limite de entrada não pode ser posterior ao encerramento" });
    if (openBarStart && openBarEnd && openBarStart >= openBarEnd)
      ctx.addIssue({ code: "custom", path: ["openBarEndLocal"], message: "O fim do open bar deve ser posterior ao início" });
    if (i.hasOpenBar && openBarStart && openBarStart < start)
      ctx.addIssue({ code: "custom", path: ["openBarStartLocal"], message: "O open bar não pode começar antes do evento" });
    if (i.hasOpenBar && openBarStart && end && openBarStart > end)
      ctx.addIssue({ code: "custom", path: ["openBarStartLocal"], message: "O open bar deve começar antes do encerramento" });
    if (i.hasOpenBar && openBarEnd && openBarEnd < start)
      ctx.addIssue({ code: "custom", path: ["openBarEndLocal"], message: "O open bar deve terminar depois da abertura" });
    if (i.hasOpenBar && openBarEnd && end && openBarEnd > end)
      ctx.addIssue({ code: "custom", path: ["openBarEndLocal"], message: "O open bar não pode terminar depois do evento" });
  });
