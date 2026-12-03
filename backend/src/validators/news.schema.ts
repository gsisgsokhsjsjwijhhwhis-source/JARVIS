import { z } from "zod";
export const newsQuerySchema = z.object({ topic: z.string().trim().min(1).max(80).optional(), limit: z.coerce.number().int().min(1).max(20).default(10) });
