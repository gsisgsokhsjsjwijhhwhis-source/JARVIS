import { describe, expect, it } from "vitest";
import {
  extractStockSymbol,
  getNewsTopics,
  isMarketHoursIntent,
  isNewsIntent,
  isStockIntent
} from "../../src/services/assistant/query-intent.js";

describe("JARVIS natural-language news intent", () => {
  it("recognizes 'what happening today' and separates India and world feeds", () => {
    const question = "What happening today in India and in the world?";
    expect(isNewsIntent(question)).toBe(true);
    expect(getNewsTopics(question)).toEqual(["India", "World"]);
  });

  it("recognizes recent cricket record queries with a common spelling variation", () => {
    const question = "Which cricketer recently Suryaamshi set a record in 53 balls?";
    expect(isNewsIntent(question)).toBe(true);
    expect(getNewsTopics(question)).toEqual(["Vaibhav Sooryavanshi 204 off 53 balls cricket"]);
  });

  it("recognizes a normal latest-news request without a topic", () => {
    expect(isNewsIntent("Tell me the latest news")).toBe(true);
    expect(getNewsTopics("Tell me the latest news")).toEqual(["India"]);
  });
});

describe("JARVIS Indian stock and index aliases", () => {
  it.each([
    ["What is Tata Gold price today?", "TATAGOLD"],
    ["Show Tata Investments current price", "TATAINVEST"],
    ["What is Nifty 50 now?", "NIFTY50"],
    ["Give me Sensex latest quote", "SENSEX"]
  ])("resolves %s", (question, symbol) => {
    expect(isStockIntent(question)).toBe(true);
    expect(extractStockSymbol(question)).toBe(symbol);
  });

  it("does not treat the greeting or 'anyone' as a ticker in a general market question", () => {
    const question = "hey Jarvis can you tell me the today's stock market anyone stock information";
    expect(isStockIntent(question)).toBe(true);
    expect(extractStockSymbol(question)).toBeNull();
  });

  it("handles stock-market opening time without inventing a ticker", () => {
    const question = "What time does the Indian stock market open and close?";
    expect(isMarketHoursIntent(question)).toBe(true);
    expect(extractStockSymbol(question)).toBeNull();
  });
});
