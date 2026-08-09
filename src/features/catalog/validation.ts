import { z } from "zod";

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use letras minusculas, numeros e hifens",
  );

const nameSchema = z.string().trim().min(2).max(120);
const optionalText = z.string().trim().max(5_000).optional();

export const citySchema = z.object({
  name: nameSchema,
  slug: slugSchema,
  stateCode: z
    .string()
    .trim()
    .length(2)
    .transform((value) => value.toUpperCase()),
  countryCode: z
    .string()
    .trim()
    .length(2)
    .transform((value) => value.toUpperCase()),
  timezone: z.string().trim().min(1).max(80),
  active: z.boolean(),
});

export const neighborhoodSchema = z.object({
  cityId: z.string().min(1),
  name: nameSchema,
  slug: slugSchema,
  active: z.boolean(),
});

export const categorySchema = z.object({
  name: nameSchema,
  slug: slugSchema,
  active: z.boolean(),
});

export const tagSchema = z.object({
  name: nameSchema,
  slug: slugSchema,
  category: z.string().trim().min(2).max(80),
  active: z.boolean(),
});

export const venueBrandSchema = z.object({
  name: nameSchema,
  slug: slugSchema,
  description: optionalText,
  websiteUrl: z.url().startsWith("https://").optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]),
});

export const weightedTagSchema = z.object({
  tagId: z.string().min(1),
  weight: z.number().int().min(1).max(100),
});

export const venueSchema = z.object({
  name: nameSchema,
  slug: slugSchema,
  description: optionalText,
  cityId: z.string().min(1),
  neighborhoodId: z.string().min(1),
  categoryId: z.string().min(1).optional(),
  brandId: z.string().min(1).optional(),
  branchName: z.string().trim().min(2).max(120).optional(),
  addressLine: z.string().trim().min(3).max(240),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{5}-?\d{3}$/, "CEP invalido")
    .optional(),
  externalUrl: z.url().startsWith("https://").optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  priceLevel: z.number().int().min(1).max(4).optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "INACTIVE", "ARCHIVED"]),
  tags: z.array(weightedTagSchema).max(40),
});

export type VenueInput = z.infer<typeof venueSchema>;
export type VenueBrandInput = z.infer<typeof venueBrandSchema>;

export const agendaSourceSchema = z.object({
  venueId: z.string().min(1).optional(),
  name: nameSchema,
  type: z.enum(["ADMIN_MANUAL", "VENUE_MANUAL"]),
  sourceUrl: z.url().optional(),
  defaultConfidence: z.number().min(0).max(1),
  lastVerifiedAt: z.date().optional(),
  status: z.enum(["ACTIVE", "PAUSED", "DISABLED"]),
});
