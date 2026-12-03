import { z } from "zod";
export const weatherQuerySchema = z.object({ location: z.string().trim().min(2).max(100).optional() });
export const weatherForecastQuerySchema = weatherQuerySchema.extend({ days: z.coerce.number().int().min(1).max(7).default(2) });
