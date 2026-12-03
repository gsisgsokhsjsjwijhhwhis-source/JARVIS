import { z } from "zod";
export const marketQuoteQuerySchema = z.object({ exchange: z.enum(["NSE", "BSE"]).default("NSE") });
export const marketSymbolSchema = z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9 .-]+$/);
