import { afterEach, describe, expect, it, vi } from "vitest";
import { YahooFinanceProvider } from "../../src/providers/markets/yahoo-finance.provider.js";

afterEach(() => vi.unstubAllGlobals());

function chartResponse(previousClose = 100) {
  const now = Math.floor(Date.now() / 1000);
  return new Response(JSON.stringify({
    chart: {
      result: [{
        meta: { chartPreviousClose: previousClose, currency: "INR" },
        timestamp: [now - 300, now - 60],
        indicators: {
          quote: [{
            open: [101, 102],
            high: [103, 104],
            low: [100, 101],
            close: [102, 103],
            volume: [1000, 1500]
          }]
        }
      }],
      error: null
    }
  }), { status: 200, headers: { "content-type": "application/json" } });
}

describe("Yahoo Finance Indian market quotes", () => {
  it("resolves Tata Gold by its natural name and returns price/session details", async () => {
    const fetchMock = vi.fn().mockResolvedValue(chartResponse(100));
    vi.stubGlobal("fetch", fetchMock);

    const quote = await new YahooFinanceProvider().getDailyQuote("Tata Gold", "NSE");

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/TATAGOLD.NS");
    expect(quote.symbol).toBe("TATAGOLD");
    expect(quote.displayName).toBe("Tata Gold ETF");
    expect(quote.price).toBe(103);
    expect(quote.open).toBe(101);
    expect(quote.high).toBe(104);
    expect(quote.low).toBe(100);
    expect(quote.previousClose).toBe(100);
    expect(quote.regularMarketOpen).toBe("09:15");
    expect(quote.regularMarketClose).toBe("15:30");
    expect(quote.currency).toBe("INR");
    expect(quote.source).toBe("Yahoo Finance (unofficial)");
  });

  it("returns NIFTY 50 in index points instead of rupees", async () => {
    const fetchMock = vi.fn().mockResolvedValue(chartResponse(26000));
    vi.stubGlobal("fetch", fetchMock);

    const quote = await new YahooFinanceProvider().getDailyQuote("NIFTY 50", "NSE");

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("%5ENSEI");
    expect(quote.symbol).toBe("NIFTY 50");
    expect(quote.displayName).toBe("NIFTY 50");
    expect(quote.currency).toBe("POINTS");
    expect(quote.price).toBe(103);
  });

  it("resolves SENSEX to the BSE index ticker and reports index points", async () => {
    const fetchMock = vi.fn().mockResolvedValue(chartResponse(84000));
    vi.stubGlobal("fetch", fetchMock);

    const quote = await new YahooFinanceProvider().getDailyQuote("SENSEX", "BSE");

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("%5EBSESN");
    expect(quote.symbol).toBe("SENSEX");
    expect(quote.exchange).toBe("BSE");
    expect(quote.currency).toBe("POINTS");
  });

  it("maps Tata Investment to the NSE listing", async () => {
    const fetchMock = vi.fn().mockResolvedValue(chartResponse());
    vi.stubGlobal("fetch", fetchMock);

    const quote = await new YahooFinanceProvider().getDailyQuote("Tata Investments", "NSE");

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/TATAINVEST.NS");
    expect(quote.symbol).toBe("TATAINVEST");
    expect(quote.displayName).toBe("Tata Investment Corporation");
  });

  it("returns a clear rate-limit error when the free source throttles requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("Too many requests", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(new YahooFinanceProvider().getDailyQuote("RELIANCE", "NSE"))
      .rejects.toMatchObject({ code: "MARKET_PROVIDER_LIMIT", statusCode: 503 });
  });
});
