export interface ApiEnvelope<T> { data: T; meta?: { requestId?: string } }
export interface ApiErrorEnvelope { error?: { code?: string; message?: string }; message?: string }

export interface User {
  id: string; email: string; displayName: string | null; avatarUrl: string | null;
  timezone: string; createdAt: string;
}
export type SpeechLanguage = "en" | "hi" | "kn";
export type SpeechVoiceId = "cymHWdiF8WjUCg6vvFxx" | "6WwXjDDEMyNmFG95zycZ" | "P1bg08DkjqiVEzOn76yG";
export interface Settings {
  id: string; userId: string; preferredLocation: string | null;
  temperatureUnit: "CELSIUS" | "FAHRENHEIT"; voiceEnabled: boolean; timezone: string;
  speechLanguage: SpeechLanguage; speechVoiceId: SpeechVoiceId;
}
export interface Reminder {
  id: string; title: string; description: string | null; dueAt: string | null; dueDate: string | null;
  timeZone: string; status: "PENDING" | "COMPLETED" | "CANCELLED";
  completedAt: string | null; createdAt: string;
}
export interface Memory {
  id: string; category: "PERSONAL" | "PREFERENCE" | "GOAL" | "IMPORTANT_NOTE";
  content: string; approvedAt: string; createdAt: string; updatedAt: string;
}
export interface WeatherLocation { name: string; country?: string; admin1?: string }
export interface WeatherCurrent {
  observedAt: string; temperatureC: number; feelsLikeC: number; humidityPercent: number;
  windSpeedKmh: number; precipitationMm: number; condition: string;
}
export interface WeatherDay {
  date: string; minimumC: number; maximumC: number;
  precipitationProbabilityPercent: number | null; condition: string;
}
export interface WeatherCurrentResponse {
  location: WeatherLocation; current: WeatherCurrent; source: string; attribution: string; retrievedAt: string;
}
export interface WeatherForecastResponse {
  location: WeatherLocation; daily: WeatherDay[]; source: string; attribution: string; retrievedAt: string;
}
export interface NewsArticle { title: string; summary: string; publisher: string; url: string; publishedAt: string | null }
export interface NewsResponse { articles: NewsArticle[]; source: string; retrievedAt: string; notice: string }
export interface StockQuote {
  symbol: string; displayName: string; exchange: "NSE" | "BSE"; currency: "INR" | "POINTS";
  lastTradingDate: string; quoteTime: string | null; price: number; open: number;
  high: number; low: number; previousClose: number | null; changePercent: number | null;
  volume: number; priceStatus: "delayed" | "previous_close"; source: string; sourceUrl: string;
  regularMarketOpen: "09:15"; regularMarketClose: "15:30"; marketTimeZone: "Asia/Kolkata";
  retrievedAt: string; notice: string;
}
export interface MarketOverview {
  quotes: Array<
    | { status: "ok"; quote: StockQuote }
    | { status: "unavailable"; symbol: string; exchange: string; message: string }
  >;
  note: string;
}
export interface WatchlistItem { id: string; symbol: string; exchange: "NSE" | "BSE"; createdAt: string }
export interface AssistantSource { label: string; url?: string; retrievedAt?: string }
export interface AssistantReply { answer: string; sources: AssistantSource[] }
