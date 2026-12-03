const newsPattern = /\b(?:news|headlines?|current affairs|latest updates?|breaking news|what(?:'s| is)? happening|today in|what happened|what(?:'s| is) going on|recent events|today(?:'s)? updates?|latest in|cricket|cricketer|sooryavanshi|suryavanshi|suryaamshi)\b|समाचार|खबर|ख़बर|न्यूज़|ताज़ा खबर|आज की खबर|क्रिकेट/iu;

export function isNewsIntent(message: string): boolean {
  return newsPattern.test(message);
}

export function getNewsTopics(message: string): string[] {
  const input = message.trim();
  const topics: string[] = [];
  const add = (topic: string) => {
    if (topic && !topics.some((item) => item.toLowerCase() === topic.toLowerCase())) topics.push(topic);
  };

  const namedPlayer = /\b(?:sooryavanshi|suryavanshi|suryaamshi)\b/i.test(input);
  if (namedPlayer) {
    add("Vaibhav Sooryavanshi 204 off 53 balls cricket");
  } else if (/\b(cricket|cricketer|ipl|test match|odi|t20)\b/i.test(input)) {
    add("India cricket latest");
  }

  if (/\b(india|indian|bharat)\b|भारत|भारतीय|इंडिया/iu.test(input)) add("India");
  if (/\b(world|global|international)\b|दुनिया|विश्व/iu.test(input)) add("World");

  const explicit = input.match(/\b(?:about|on|regarding)\s+([\p{L}\p{N}][\p{L}\p{N} .,'&-]{1,65}?)(?=\s+(?:today|tonight|this week|recently|latest|news|headlines)\b|[?.!]|$)/iu);
  if (explicit?.[1]) {
    const explicitTopic = explicit[1].trim();
    if (explicitTopic && !/^(today|tomorrow|the world|india)$/i.test(explicitTopic)) add(explicitTopic);
  }

  if (!topics.length) {
    const broad = input.match(/\b(?:in|from)\s+([\p{L}][\p{L} .'-]{1,45})\s*(?:today|right now|recently)?\s*[?.!]*$/iu);
    if (broad?.[1]) add(broad[1].trim());
  }

  if (!topics.length) add("India");
  return topics.slice(0, 4);
}

const stockAliases: Array<{ pattern: RegExp; symbol: string }> = [
  { pattern: /निफ्टी\s*50|निफ्टी/iu, symbol: "NIFTY50" },
  { pattern: /सेंसेक्स/iu, symbol: "SENSEX" },
  { pattern: /\btata\s+gold(?:\s+etf)?\b|\btatagold\b/i, symbol: "TATAGOLD" },
  { pattern: /\btata\s+investments?\b|\btatainvest\b/i, symbol: "TATAINVEST" },
  { pattern: /\bnifty\s*50\b|\bnifty\b/i, symbol: "NIFTY50" },
  { pattern: /\bsensex\b/i, symbol: "SENSEX" }
];

const stockStopWords = new Set([
  "WHAT", "WHATS", "IS", "THE", "DO", "DOES", "WHEN", "A", "AT", "STOCK", "STOCKS", "PRICE", "TODAY", "TODAYS", "CURRENT", "LATEST",
  "SHARE", "MARKET", "OF", "FOR", "PLEASE", "SHOW", "ME", "GET", "TELL", "MY", "AND",
  "IN", "ON", "TO", "BSE", "NSE", "SHOULD", "BUY", "SELL", "UP", "DOWN", "THAT",
  "WILL", "GO", "BE", "WHICH", "CAN", "COULD", "WOULD", "RISE", "FALL", "NEXT",
  "WEEK", "MONTH", "OPEN", "OPENING", "CLOSE", "CLOSING", "TIME", "TIMING", "HOURS",
  "ETF", "INDEX", "INDIA", "INDIAN", "TATA", "INVESTMENT", "INVESTMENTS", "GOLD",
  "NEWS", "UPDATE", "UPDATES", "OVERVIEW", "SUMMARY", "TREND", "PERFORMANCE", "INFO", "INFORMATION",
  "CURRENT", "OVERALL", "INDICES", "INDEXES", "NSE", "BSE",
  "HEY", "HELLO", "HI", "JARVIS", "CAN", "YOU", "I", "ME", "ANY", "ANYONE", "INFORMATION", "ABOUT", "MY", "PLEASE", "TELL"
]);

export function extractStockSymbol(message: string): string | null {
  for (const alias of stockAliases) {
    if (alias.pattern.test(message)) return alias.symbol;
  }
  const tokens = message.toUpperCase().match(/\b[A-Z][A-Z0-9.-]{1,14}\b/g) ?? [];
  return tokens.find((token) => !stockStopWords.has(token)) ?? null;
}

export function isStockIntent(message: string): boolean {
  return /\b(stock|stocks|share price|share market|stock market|nifty|sensex|market price|market quote|ticker|equity|etf)\b|शेयर|स्टॉक|निफ्टी|सेंसेक्स/iu.test(message)
    || /\btata\s+(?:gold|investments?)\b/i.test(message)
    || /\b(?:tatagold|tatainvest)\b/i.test(message);
}

export function isMarketHoursIntent(message: string): boolean {
  return (/\b(?:market|stock market|share market|trading)\b|बाजार|शेयर बाजार|ट्रेडिंग/iu.test(message))
    && (/\b(?:open|opening|close|closing|hours|timings?|time)\b|खुलता|खुलने|बंद|समय|घंटे/iu.test(message))
    && !extractStockSymbol(message);
}
