import { AppError } from "../../utils/app-error.js";
import { logger } from "../../config/logger.js";
import type { ExchangeCode, MarketProvider, StockQuote } from "./market-provider.interface.js";

interface InstrumentAlias {
  ticker: string;
  symbol: string;
  displayName: string;
  exchange: ExchangeCode;
}
interface QuoteBar {
  timestamp: number;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  volume: number | null;
}
interface ChartResult {
  meta: Record<string, unknown>;
  bars: QuoteBar[];
}
const aliases: Record<string, InstrumentAlias> = {
  "TATA GOLD": { ticker: "TATAGOLD.NS", symbol: "TATAGOLD", displayName: "Tata Gold ETF", exchange: "NSE" },
  "TATA GOLD ETF": { ticker: "TATAGOLD.NS", symbol: "TATAGOLD", displayName: "Tata Gold ETF", exchange: "NSE" },
  "TATAGOLD": { ticker: "TATAGOLD.NS", symbol: "TATAGOLD", displayName: "Tata Gold ETF", exchange: "NSE" },
  "TATA INVESTMENT": { ticker: "TATAINVEST.NS", symbol: "TATAINVEST", displayName: "Tata Investment Corporation", exchange: "NSE" },
  "TATA INVESTMENTS": { ticker: "TATAINVEST.NS", symbol: "TATAINVEST", displayName: "Tata Investment Corporation", exchange: "NSE" },
  "TATAINVEST": { ticker: "TATAINVEST.NS", symbol: "TATAINVEST", displayName: "Tata Investment Corporation", exchange: "NSE" },
  "NIFTY": { ticker: "^NSEI", symbol: "NIFTY 50", displayName: "NIFTY 50", exchange: "NSE" },
  "NIFTY50": { ticker: "^NSEI", symbol: "NIFTY 50", displayName: "NIFTY 50", exchange: "NSE" },
  "NIFTY 50": { ticker: "^NSEI", symbol: "NIFTY 50", displayName: "NIFTY 50", exchange: "NSE" },
  "SENSEX": { ticker: "^BSESN", symbol: "SENSEX", displayName: "S&P BSE SENSEX", exchange: "BSE" },
  "BSE SENSEX": { ticker: "^BSESN", symbol: "SENSEX", displayName: "S&P BSE SENSEX", exchange: "BSE" }
};
const cache = new Map<string, { expiresAt: number; value: StockQuote }>();
const CACHE_TTL_MS = 45_000;
const MAX_RESPONSE_BYTES = 2_000_000;
const MARKET_NOTICE =
  "Indicative quote from Yahoo Finance's unofficial chart interface. Data can be delayed and is not an exchange-authorized real-time feed. Do not use it as the sole basis for a trade. Normal NSE/BSE equity trading is 9:15 AM–3:30 PM IST on exchange working days; holidays and special sessions can differ.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}
function numberOrNull(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (value === "") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}
function localDate(timestamp: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date(timestamp * 1000));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return String(values.year) + "-" + String(values.month) + "-" + String(values.day);
}
function currentIndiaDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
}
function resolveInstrument(symbol: string, exchange: ExchangeCode): InstrumentAlias {
  const normalized = symbol.trim().toUpperCase().replace(/\s+/g, " ");
  const alias = aliases[normalized];
  if (alias) {
    // Market index aliases always resolve to their primary index exchange.
    if (alias.ticker.startsWith("^")) return alias;
    if (exchange === "BSE" && alias.exchange === "NSE") {
      return { ...alias, ticker: alias.ticker.replace(/\\.NS$/i, ".BO"), exchange: "BSE" };
    }
    return alias;
  }

  if (!/^[A-Z0-9][A-Z0-9.-]{0,31}$/.test(normalized)) {
    throw new AppError(400, "STOCK_SYMBOL_INVALID", "Enter a valid Indian stock symbol, such as RELIANCE, TATAGOLD or TATAINVEST.");
  }

  const hasExchangeSuffix = /\.(?:NS|BO)$/i.test(normalized);
  const ticker = hasExchangeSuffix ? normalized : normalized + (exchange === "NSE" ? ".NS" : ".BO");
  const cleanSymbol = normalized.replace(/\.(?:NS|BO)$/i, "");
  return {
    ticker,
    symbol: cleanSymbol,
    displayName: cleanSymbol,
    exchange: exchange
  };
}

async function fetchChart(ticker: string, range: "5d" | "1mo", interval: "5m" | "1d"): Promise<ChartResult> {
  const url = new URL("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(ticker));
  url.search = new URLSearchParams({
    range,
    interval,
    includePrePost: "false",
    events: "div,splits"
  }).toString();

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        accept: "application/json",
        "user-agent": "Mozilla/5.0 (compatible; JARVISPersonalAssistant/1.0; +https://finance.yahoo.com/)"
      },
      signal: AbortSignal.timeout(12_000)
    });
  } catch {
    logger.warn("Yahoo Finance market request could not connect", { host: url.host });
    throw new AppError(503, "MARKET_PROVIDER_UNAVAILABLE", "Market quotes are temporarily unavailable. Please retry shortly.");
  }

  if (!response.ok) {
    logger.warn("Yahoo Finance market request was rejected", { upstreamStatus: response.status });
    if (response.status === 404) throw new AppError(404, "STOCK_NOT_FOUND", "No Yahoo Finance quote was found for that symbol.");
    if (response.status === 429) throw new AppError(503, "MARKET_PROVIDER_LIMIT", "The free market-data source is rate-limiting requests. Please retry shortly.");
    throw new AppError(502, "MARKET_PROVIDER_ERROR", "The market-data source returned an error.");
  }

  const text = await response.text();
  if (text.length > MAX_RESPONSE_BYTES) {
    throw new AppError(502, "MARKET_RESPONSE_TOO_LARGE", "The market-data source returned an oversized response.");
  }

  let payload: unknown;
  try { payload = JSON.parse(text) as unknown; }
  catch { throw new AppError(502, "MARKET_RESPONSE_INVALID", "The market-data source returned invalid JSON."); }

  const chart = asRecord(asRecord(payload).chart);
  const chartError = chart.error;
  if (chartError) {
    logger.warn("Yahoo Finance chart returned an instrument error");
    throw new AppError(404, "STOCK_NOT_FOUND", "No market data was found for that stock or index.");
  }
  const resultList = Array.isArray(chart.result) ? chart.result : [];
  const result = asRecord(resultList[0]);
  const meta = asRecord(result.meta);
  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const indicators = asRecord(result.indicators);
  const quoteList = Array.isArray(indicators.quote) ? indicators.quote : [];
  const quote = asRecord(quoteList[0]);

  const values = {
    open: Array.isArray(quote.open) ? quote.open : [],
    high: Array.isArray(quote.high) ? quote.high : [],
    low: Array.isArray(quote.low) ? quote.low : [],
    close: Array.isArray(quote.close) ? quote.close : [],
    volume: Array.isArray(quote.volume) ? quote.volume : []
  };

  const bars: QuoteBar[] = timestamps.flatMap((timestamp, index) => {
    const time = numberOrNull(timestamp);
    const close = numberOrNull(values.close[index]);
    if (time === null || close === null) return [];
    return [{
      timestamp: time,
      open: numberOrNull(values.open[index]),
      high: numberOrNull(values.high[index]),
      low: numberOrNull(values.low[index]),
      close,
      volume: numberOrNull(values.volume[index])
    }];
  }).sort((a, b) => a.timestamp - b.timestamp);

  return { meta, bars };
}

export class YahooFinanceProvider implements MarketProvider {
  async getDailyQuote(symbol: string, exchange: ExchangeCode): Promise<StockQuote> {
    const instrument = resolveInstrument(symbol, exchange);
    const cacheKey = instrument.ticker;
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    let chart = await fetchChart(instrument.ticker, "5d", "5m");
    let bars = chart.bars;
    let usedIntraday = true;

    if (!bars.length) {
      chart = await fetchChart(instrument.ticker, "1mo", "1d");
      bars = chart.bars;
      usedIntraday = false;
    }

    const latest = bars[bars.length - 1];
    if (!latest) {
      throw new AppError(404, "STOCK_NOT_FOUND", "No recent quote was returned for " + instrument.displayName + ".");
    }

    const lastTradingDate = localDate(latest.timestamp);
    const dailyBars = bars.filter((bar) => localDate(bar.timestamp) === lastTradingDate);
    const barsForDay = dailyBars.length ? dailyBars : [latest];
    const open = barsForDay.find((bar) => bar.open !== null)?.open ?? latest.open ?? latest.close ?? 0;
    const highValues = barsForDay.map((bar) => bar.high).filter((value): value is number => value !== null);
    const lowValues = barsForDay.map((bar) => bar.low).filter((value): value is number => value !== null);
    const volume = barsForDay.reduce((sum, bar) => sum + (bar.volume ?? 0), 0);
    const previousClose = numberOrNull(chart.meta.chartPreviousClose) ??
      numberOrNull(chart.meta.previousClose);
    const price = latest.close ?? numberOrNull(chart.meta.regularMarketPrice);
    if (price === null || price === undefined) {
      throw new AppError(502, "MARKET_RESPONSE_INVALID", "The market-data source omitted the latest price.");
    }

    const change = previousClose === null ? null : price - previousClose;
    const changePercent = previousClose === null || previousClose === 0 ? null : (change! / previousClose) * 100;
    const quoteTime = new Date(latest.timestamp * 1000).toISOString();
    const quote: StockQuote = {
      symbol: instrument.symbol,
      displayName: instrument.displayName,
      exchange: instrument.exchange,
      currency: instrument.ticker.startsWith("^") ? "POINTS" : "INR",
      lastTradingDate,
      quoteTime,
      price,
      open,
      high: highValues.length ? Math.max(...highValues) : price,
      low: lowValues.length ? Math.min(...lowValues) : price,
      previousClose,
      change,
      changePercent,
      volume,
      sma5: null,
      sma20: null,
      trend: "insufficient_history",
      priceStatus: usedIntraday && lastTradingDate === currentIndiaDate() ? "delayed" : "previous_close",
      source: "Yahoo Finance (unofficial)",
      sourceUrl: "https://finance.yahoo.com/quote/" + encodeURIComponent(instrument.ticker) + "/",
      regularMarketOpen: "09:15",
      regularMarketClose: "15:30",
      marketTimeZone: "Asia/Kolkata",
      retrievedAt: new Date().toISOString(),
      notice: MARKET_NOTICE
    };

    cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: quote });
    return quote;
  }
}
