import { z } from "zod";
import { agendaSourceTypes } from "../domain/agenda-source";

export const createAgendaSourceSchema = z.object({
  venueId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(120),
  type: z.enum(agendaSourceTypes),
  sourceUrl: z.url().optional(),
  defaultConfidence: z.number().min(0).max(1),
  lastVerifiedAt: z.date().optional(),
  createdById: z.string().min(1),
});
