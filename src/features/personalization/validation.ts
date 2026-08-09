import { z } from "zod";

export const preferenceInputSchema = z.object({
  categoryIds: z.array(z.string().min(1)).max(50),
  tagIds: z.array(z.string().min(1)).max(100),
  neighborhoodIds: z.array(z.string().min(1)).max(50),
  priceLevels: z.array(z.coerce.number().int().min(1).max(4)).max(4),
  skipped: z.boolean().default(false),
});
