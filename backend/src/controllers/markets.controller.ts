import { asyncHandler } from "../utils/async-handler.js";
import { requireUserId } from "../utils/auth-context.js";
import { marketQuoteQuerySchema, marketSymbolSchema } from "../validators/markets.schema.js";
import { getMarketOverview, getStockQuote } from "../services/markets/markets.service.js";
export const getOverview = asyncHandler(async (req, res) => {
  const data = await getMarketOverview(requireUserId(req));
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
export const getStock = asyncHandler(async (req, res) => {
  const symbol = marketSymbolSchema.parse(req.params.symbol);
  const query = marketQuoteQuerySchema.parse(req.query);
  const data = await getStockQuote(symbol, query.exchange);
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
