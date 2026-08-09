import { createHash } from "node:crypto";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { z } from "zod";
import { slugSchema, weightedTagSchema } from "@/features/catalog/validation";
import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";

export const eventSchema = z
  .object({
    venueId: z.string().min(1),
    title: z.string().trim().min(2).max(200),
    slug: slugSchema,
    description: z.string().trim().max(10_000).optional(),
    startLocal: z.string().datetime({ local: true }),
    endLocal: z.string().datetime({ local: true }).optional(),
    lastEntryLocal: z.string().datetime({ local: true }).optional(),
    hasOpenBar: z.boolean().default(false),
    openBarDescription: z.string().trim().max(2_000).optional(),
    openBarStartLocal: z.string().datetime({ local: true }).optional(),
    openBarEndLocal: z.string().datetime({ local: true }).optional(),
    timezone: z.string().trim().min(1).max(80).default("America/Sao_Paulo"),
    priceMin: z.number().nonnegative().optional(),
    priceMax: z.number().nonnegative().optional(),
    isFree: z.boolean(),
    externalUrl: z.url().optional(),
    status: z.enum([
      "DRAFT",
      "PENDING_REVIEW",
      "PUBLISHED",
      "CANCELLED",
      "EXPIRED",
      "ARCHIVED",
    ]),
    tags: z.array(weightedTagSchema).max(40),
    primarySourceId: z.string().min(1).optional(),
  })
  .refine((input) => !input.isFree || (!input.priceMin && !input.priceMax), {
    message: "Evento gratuito nao pode ter preco maior que zero",
    path: ["priceMin"],
  })
  .refine(
    (input) =>
      input.priceMin === undefined ||
      input.priceMax === undefined ||
      input.priceMax >= input.priceMin,
    {
      message: "Preco maximo deve ser maior ou igual ao minimo",
      path: ["priceMax"],
    },
  )
  .superRefine((input, context) => {
    const start = fromZonedTime(input.startLocal, input.timezone);
    const end = input.endLocal
      ? fromZonedTime(input.endLocal, input.timezone)
      : null;
    const lastEntry = input.lastEntryLocal
      ? fromZonedTime(input.lastEntryLocal, input.timezone)
      : null;
    const openBarStart = input.openBarStartLocal
      ? fromZonedTime(input.openBarStartLocal, input.timezone)
      : null;
    const openBarEnd = input.openBarEndLocal
      ? fromZonedTime(input.openBarEndLocal, input.timezone)
      : null;
    if (lastEntry && lastEntry <= start)
      context.addIssue({
        code: "custom",
        message: "Limite de entrada deve ser posterior à abertura",
        path: ["lastEntryLocal"],
      });
    if (lastEntry && end && lastEntry > end)
      context.addIssue({
        code: "custom",
        message: "Limite de entrada deve ser anterior ou igual ao encerramento",
        path: ["lastEntryLocal"],
      });
    if (openBarStart && openBarEnd && openBarStart >= openBarEnd)
      context.addIssue({
        code: "custom",
        message: "Início do open bar deve ser anterior ao fim",
        path: ["openBarEndLocal"],
      });
    if (input.hasOpenBar) {
      if (openBarStart && openBarStart < start)
        context.addIssue({
          code: "custom",
          message: "Open bar não pode começar antes da abertura",
          path: ["openBarStartLocal"],
        });
      if (end && openBarStart && openBarStart > end)
        context.addIssue({
          code: "custom",
          message: "Open bar deve começar dentro do evento",
          path: ["openBarStartLocal"],
        });
      if (end && openBarEnd && openBarEnd > end)
        context.addIssue({
          code: "custom",
          message: "Open bar deve terminar dentro do evento",
          path: ["openBarEndLocal"],
        });
      if (openBarEnd && openBarEnd < start)
        context.addIssue({
          code: "custom",
          message: "Open bar deve terminar depois da abertura",
          path: ["openBarEndLocal"],
        });
    }
  })
  .refine(
    (input) =>
      !input.endLocal ||
      fromZonedTime(input.endLocal, input.timezone) >
        fromZonedTime(input.startLocal, input.timezone),
    { message: "Data final deve ser posterior a inicial", path: ["endLocal"] },
  )
  .refine(
    (input) => input.status !== "PUBLISHED" || Boolean(input.primarySourceId),
    {
      message: "Uma fonte primaria e obrigatoria para publicar",
      path: ["primarySourceId"],
    },
  );

export type EventInput = z.infer<typeof eventSchema>;

export function generateDeduplicationKey(input: {
  venueId: string;
  title: string;
  startAt: Date;
  timezone: string;
}) {
  const localStart = formatInTimeZone(
    input.startAt,
    input.timezone,
    "yyyy-MM-dd'T'HH:mm",
  );
  const raw = `${input.venueId}|${normalizeEventTitle(input.title)}|${localStart}`;
  return createHash("sha256").update(raw).digest("hex");
}

export function buildEventData(input: EventInput) {
  const startAt = fromZonedTime(input.startLocal, input.timezone);
  const endAt = input.endLocal
    ? fromZonedTime(input.endLocal, input.timezone)
    : null;
  const lastEntryAt = input.lastEntryLocal
    ? fromZonedTime(input.lastEntryLocal, input.timezone)
    : null;
  const openBarStartAt =
    input.hasOpenBar && input.openBarStartLocal
      ? fromZonedTime(input.openBarStartLocal, input.timezone)
      : null;
  const openBarEndAt =
    input.hasOpenBar && input.openBarEndLocal
      ? fromZonedTime(input.openBarEndLocal, input.timezone)
      : null;
  const normalizedTitle = normalizeEventTitle(input.title);
  const deduplicationKey = generateDeduplicationKey({
    venueId: input.venueId,
    title: input.title,
    startAt,
    timezone: input.timezone,
  });

  return {
    venueId: input.venueId,
    title: input.title,
    normalizedTitle,
    slug: input.slug,
    description: input.description ?? null,
    startAt,
    endAt,
    lastEntryAt,
    hasOpenBar: input.hasOpenBar,
    openBarDescription: input.hasOpenBar
      ? (input.openBarDescription ?? null)
      : null,
    openBarStartAt,
    openBarEndAt,
    timezone: input.timezone,
    priceMin: input.isFree ? null : (input.priceMin ?? null),
    priceMax: input.isFree ? null : (input.priceMax ?? null),
    isFree: input.isFree,
    externalUrl: input.externalUrl ?? null,
    status: input.status,
    deduplicationKey,
    publishedAt: input.status === "PUBLISHED" ? new Date() : null,
    cancelledAt: input.status === "CANCELLED" ? new Date() : null,
    expiredAt: input.status === "EXPIRED" ? new Date() : null,
    tags: input.tags,
    primarySourceId: input.primarySourceId,
  };
}
