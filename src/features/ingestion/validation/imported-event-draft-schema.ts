import { z } from "zod";
import { DEFAULT_TIMEZONE } from "../contracts/imported-event-input";

export const createImportedEventDraftSchema = z
  .object({
    agendaSourceId: z.string().min(1),
    venueId: z.string().min(1).optional(),
    submittedById: z.string().min(1).optional(),
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(10_000).optional(),
    startAt: z.date().optional(),
    endAt: z.date().optional(),
    timezone: z.string().min(1).default(DEFAULT_TIMEZONE),
    priceMin: z.number().nonnegative().optional(),
    priceMax: z.number().nonnegative().optional(),
    isFree: z.boolean().optional(),
    externalUrl: z.url().optional(),
    sourceUrl: z.url().optional(),
    confidence: z.number().min(0).max(1),
    rawPayload: z.unknown().optional(),
  })
  .refine(({ startAt, endAt }) => !startAt || !endAt || endAt > startAt, {
    message: "endAt must be after startAt",
    path: ["endAt"],
  })
  .refine(
    ({ priceMin, priceMax }) =>
      priceMin === undefined || priceMax === undefined || priceMax >= priceMin,
    {
      message: "priceMax must be greater than or equal to priceMin",
      path: ["priceMax"],
    },
  );
