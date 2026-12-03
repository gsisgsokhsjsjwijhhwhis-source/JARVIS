import { AppError } from "../../utils/app-error.js";
import { env } from "../../config/env.js";
import type { ExchangeCode, MarketProvider, StockQuote } from "./market-provider.interface.js";

const cache = new Map<string, { expiresAt: number; value: StockQuote }>();
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const DAILY_BUDGET = 20;
let budgetDay = new Date().toISOString().slice(0, 10);
let requestsToday = 0;

function asNumber(value: unknown, field: string): number {
  if (typeof value !== "string" && typeof value !== "number") throw new AppError(502, "MARKET_RESPONSE_INVALID", "The market provider omitted a valid " + field + ".");
  const number = Number(value);
  if (!Number.isFinite(number)) throw new AppError(502, "MARKET_RESPONSE_INVALID", "The market provider returned an invalid " + field + ".");
  return number;
}
function average(values: number[]): number | null { return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null; }

export class AlphaVantageProvider implements MarketProvider {
  async getDailyQuote(symbol: string, exchange: ExchangeCode): Promise<StockQuote> {
    if (!env.MARKET_DATA_API_KEY) throw new AppError(503, "MARKET_DATA_NOT_CONFIGURED", "Add a market-data API key in the backend environment to request stock prices.");
    if (env.MARKET_DATA_PROVIDER !== "alpha-vantage") throw new AppError(503, "MARKET_DATA_NOT_CONFIGURED", "No market-data provider is configured.");
    const normalizedSymbol = symbol.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9.-]{0,31}$/.test(normalizedSymbol)) throw new AppError(400, "STOCK_SYMBOL_INVALID", "Enter a valid stock symbol.");

    const cacheKey = exchange + ":" + normalizedSymbol;
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const today = new Date().toISOString().slice(0, 10);
    if (today !== budgetDay) { budgetDay = today; requestsToday = 0; }
    if (requestsToday >= DAILY_BUDGET) throw new AppError(503, "MARKET_DAILY_BUDGET_REACHED", "JARVIS has reached its local daily market-data safety limit. Try again tomorrow.");

    const providerSymbol = normalizedSymbol.endsWith("." + exchange) ? normalizedSymbol : normalizedSymbol + "." + exchange;
    const url = new URL("https://www.alphavantage.co/query");
    url.search = new URLSearchParams({ function: "TIME_SERIES_DAILY", symbol: providerSymbol, outputsize: "compact", apikey: env.MARKET_DATA_API_KEY }).toString();

    requestsToday += 1;
    let response: Response;
    try { response = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { accept: "application/json" } }); }
    catch { throw new AppError(503, "MARKET_PROVIDER_UNAVAILABLE", "The market-data provider is temporarily unavailable."); }
    if (!response.ok) throw new AppError(502, "MARKET_PROVIDER_ERROR", "The market-data provider returned an error.");

    const text = await response.text();
    if (text.length > 2_000_000) throw new AppError(502, "MARKET_RESPONSE_TOO_LARGE", "The market-data provider returned an oversized response.");
    let payload: Record<string, unknown>;
    try { payload = JSON.parse(text) as Record<string, unknown>; }
    catch { throw new AppError(502, "MARKET_RESPONSE_INVALID", "The market-data provider returned invalid data."); }

    if (typeof payload.Note === "string" || typeof payload.Information === "string") throw new AppError(503, "MARKET_PROVIDER_LIMIT", "The market-data provider rate limit or quota was reached.");
    if (typeof payload["Error Message"] === "string") throw new AppError(404, "STOCK_NOT_FOUND", "The provider could not find that exchange symbol. Check the symbol and exchange.");
    const series = payload["Time Series (Daily)"];
    if (!series || typeof series !== "object" || Array.isArray(series)) throw new AppError(404, "STOCK_NOT_FOUND", "No daily data is available for that symbol on the selected exchange.");

    const rows = Object.entries(series as Record<string, unknown>).map(([date, raw]) => {
      if (!raw || typeof raw !== "object") throw new AppError(502, "MARKET_RESPONSE_INVALID", "The market provider returned an invalid daily record.");
      const item = raw as Record<string, unknown>;
      return {
        date, open: asNumber(item["1. open"], "open"), high: asNumber(item["2. high"], "high"),
        low: asNumber(item["3. low"], "low"), close: asNumber(item["4. close"], "close"),
        volume: asNumber(item["5. volume"], "volume")
      };
    }).sort((a, b) => b.date.localeCompare(a.date));

    const latest = rows[0];
    if (!latest) throw new AppError(404, "STOCK_NOT_FOUND", "No daily data is available for that symbol.");
    const previousClose = rows[1]?.close ?? null;
    const change = previousClose === null ? null : latest.close - previousClose;
    const changePercent = previousClose === null || previousClose === 0 ? null : (change! / previousClose) * 100;
    const sma5 = average(rows.slice(0, 5).map((row) => row.close));
    const sma20 = rows.length >= 20 ? average(rows.slice(0, 20).map((row) => row.close)) : null;

    const quote: StockQuote = {
      symbol: normalizedSymbol, displayName: normalizedSymbol, exchange, currency: "INR", lastTradingDate: latest.date,
      quoteTime: null, price: latest.close, open: latest.open, high: latest.high, low: latest.low,
      previousClose, change, changePercent, volume: latest.volume, sma5, sma20,
      trend: sma20 === null ? "insufficient_history" : latest.close >= sma20 ? "above_sma20" : "below_sma20",
      priceStatus: "previous_close", source: "Alpha Vantage", sourceUrl: "https://www.alphavantage.co/documentation/",
      regularMarketOpen: "09:15", regularMarketClose: "15:30", marketTimeZone: "Asia/Kolkata",
      retrievedAt: new Date().toISOString(),
      notice: "End-of-day daily data, not an intraday or real-time quote. This indicator is descriptive, not a buy/sell recommendation."
    };
    cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: quote });
    return quote;
  }
}
