import { getPrismaClient } from "../../database/prisma.js";
import { env } from "../../config/env.js";
import { AlphaVantageProvider } from "../../providers/markets/alpha-vantage.provider.js";
import { YahooFinanceProvider } from "../../providers/markets/yahoo-finance.provider.js";
import type { ExchangeCode, MarketProvider } from "../../providers/markets/market-provider.interface.js";

const alphaVantage = new AlphaVantageProvider();
const yahooFinance = new YahooFinanceProvider();

function activeProvider(): MarketProvider {
  return env.MARKET_DATA_PROVIDER === "yahoo-finance" ? yahooFinance : alphaVantage;
}

export function getStockQuote(symbol: string, exchange: ExchangeCode = "NSE") {
  return activeProvider().getDailyQuote(symbol, exchange);
}

export async function getMarketOverview(userId: string) {
  const watchlist = await getPrismaClient().stockWatchlist.findMany({
    where: { userId }, orderBy: { createdAt: "desc" }, take: 10, select: { symbol: true, exchange: true }
  });
  const provider = activeProvider();
  const instruments = watchlist.length > 0
    ? watchlist
    : [{ symbol: "NIFTY 50", exchange: "NSE" as const }, { symbol: "SENSEX", exchange: "BSE" as const }];
  const results = await Promise.allSettled(
    instruments.map((item) => provider.getDailyQuote(item.symbol, item.exchange as ExchangeCode))
  );
  return {
    quotes: results.map((result, index) => result.status === "fulfilled"
      ? { status: "ok" as const, quote: result.value }
      : { status: "unavailable" as const, symbol: instruments[index]!.symbol, exchange: instruments[index]!.exchange, message: "A quote could not be retrieved for this index or watchlist item. Check the provider and retry." }),
    note: env.MARKET_DATA_PROVIDER === "yahoo-finance"
      ? (watchlist.length === 0
        ? "Default India benchmarks: NIFTY 50 and SENSEX. Quotes use Yahoo Finance's unofficial chart interface and can be delayed; they are indicative, not exchange-authorized real-time data."
        : "Quotes come from Yahoo Finance's unofficial chart interface and can be delayed. They are indicative only, not exchange-authorized real-time data.")
      : "The configured Alpha Vantage feed supplies daily historical quotes. Values are end-of-day, not live intraday prices."
  };
}
