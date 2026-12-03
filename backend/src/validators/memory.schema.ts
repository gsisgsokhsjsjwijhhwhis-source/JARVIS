import { z } from "zod";

export const memoryCategorySchema = z.enum(["PERSONAL", "PREFERENCE", "GOAL", "IMPORTANT_NOTE"]);
export const createMemorySchema = z.object({
  category: memoryCategorySchema,
  content: z.string().trim().min(1).max(2000),
  explicitApproval: z.literal(true)
});
export const updateMemorySchema = z.object({
  category: memoryCategorySchema.optional(),
  content: z.string().trim().min(1).max(2000).optional()
}).refine((value) => value.category !== undefined || value.content !== undefined);
