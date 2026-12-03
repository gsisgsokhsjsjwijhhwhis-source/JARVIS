export type ExchangeCode = "NSE" | "BSE";
export interface StockQuote {
  symbol: string;
  displayName: string;
  exchange: ExchangeCode;
  currency: "INR" | "POINTS";
  lastTradingDate: string;
  quoteTime: string | null;
  price: number;
  open: number;
  high: number;
  low: number;
  previousClose: number | null;
  change: number | null;
  changePercent: number | null;
  volume: number;
  sma5: number | null;
  sma20: number | null;
  trend: "above_sma20" | "below_sma20" | "insufficient_history";
  priceStatus: "delayed" | "previous_close";
  source: "Alpha Vantage" | "Yahoo Finance (unofficial)";
  sourceUrl: string;
  regularMarketOpen: "09:15";
  regularMarketClose: "15:30";
  marketTimeZone: "Asia/Kolkata";
  retrievedAt: string;
  notice: string;
}
export interface MarketProvider {
  getDailyQuote(symbol: string, exchange: ExchangeCode): Promise<StockQuote>;
}
