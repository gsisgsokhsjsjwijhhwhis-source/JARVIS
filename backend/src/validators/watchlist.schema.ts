import { z } from "zod";
import { extractStockSymbol } from "../services/assistant/query-intent.js";

export const createWatchlistSchema = z.object({
  symbol: z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9 .-]+$/)
    .transform((value) => (extractStockSymbol(value) ?? value).toUpperCase()),
  exchange: z.enum(["NSE", "BSE"]).default("NSE")
});
