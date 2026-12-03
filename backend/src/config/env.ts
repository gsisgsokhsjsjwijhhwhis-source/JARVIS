import "dotenv/config";
import { z } from "zod";
import { parseSecretKeyList } from "./secret-key-list.js";

const optionalSecret = z.string().trim().optional().transform((value) => value || undefined);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  APP_ORIGIN: z.string().url().default("http://localhost:3000"),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  DATABASE_URL: optionalSecret,
  DIRECT_URL: optionalSecret,
  SESSION_SECRET: optionalSecret,
  GOOGLE_CLIENT_ID: optionalSecret,
  GOOGLE_CLIENT_SECRET: optionalSecret,
  GOOGLE_CALLBACK_URL: z.string().url().default("http://localhost:4000/api/v1/auth/google/callback"),
  AI_PROVIDER: z.enum(["none", "openai-compatible"]).default("none"),
  AI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  AI_MODEL: optionalSecret,
  AI_API_KEYS: optionalSecret,
  AI_API_KEY: optionalSecret,
  TTS_PROVIDER: z.enum(["elevenlabs", "groq"]).default("elevenlabs"),
  ELEVENLABS_API_KEYS: optionalSecret,
  ELEVENLABS_API_KEY: optionalSecret,
  ELEVENLABS_VOICE_ID: z.string().trim().min(1).default("6WwXjDDEMyNmFG95zycZ"),
  ELEVENLABS_MODEL_ID: z.string().trim().min(1).default("eleven_flash_v2_5"),
  ELEVENLABS_STABILITY: z.coerce.number().min(0).max(1).default(0.55),
  ELEVENLABS_SIMILARITY_BOOST: z.coerce.number().min(0).max(1).default(0.8),
  ELEVENLABS_STYLE: z.coerce.number().min(0).max(1).default(0),
  ELEVENLABS_USE_SPEAKER_BOOST: z.enum(["true", "false"]).default("true").transform((value) => value === "true"),
  ELEVENLABS_SPEED: z.coerce.number().min(0.7).max(1.2).default(1.0),
  AI_TTS_MODEL: z.string().trim().min(1).default("canopylabs/orpheus-v1-english"),
  // JARVIS is intentionally restricted to the three documented male English Orpheus voices.
  AI_TTS_VOICE: z.enum(["austin", "daniel", "troy"]).default("daniel"),
  WEATHER_PROVIDER: z.enum(["open-meteo"]).default("open-meteo"),
  NEWS_PROVIDER: z.enum(["none", "google-news-rss"]).default("google-news-rss"),
  NEWS_API_KEY: optionalSecret,
  MARKET_DATA_PROVIDER: z.enum(["none", "alpha-vantage", "yahoo-finance"]).default("yahoo-finance"),
  MARKET_DATA_API_KEY: optionalSecret
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => issue.path.join(".") + ": " + issue.message).join("; ");
  throw new Error("Invalid environment configuration: " + details);
}

const elevenLabsApiKeys = parseSecretKeyList(
  parsed.data.ELEVENLABS_API_KEYS,
  parsed.data.ELEVENLABS_API_KEY
);

const corsOrigins = parsed.data.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean);
for (const origin of corsOrigins) {
  try {
    const parsedOrigin = new URL(origin);
    if (!["http:", "https:"].includes(parsedOrigin.protocol) || parsedOrigin.origin !== origin) throw new Error();
  } catch {
    throw new Error("CORS_ORIGIN must be a comma-separated list of exact http(s) origins.");
  }
}
if (!corsOrigins.includes(new URL(parsed.data.APP_ORIGIN).origin)) {
  throw new Error("CORS_ORIGIN must include APP_ORIGIN.");
}
if (parsed.data.NODE_ENV === "production") {
  if (!parsed.data.SESSION_SECRET || Buffer.byteLength(parsed.data.SESSION_SECRET) < 32 || parsed.data.SESSION_SECRET.startsWith("REPLACE_")) {
    throw new Error("Production requires SESSION_SECRET with at least 32 bytes of random data.");
  }
  if (!parsed.data.DATABASE_URL || parsed.data.DATABASE_URL.includes("USER:PASSWORD@HOST")) {
    throw new Error("Production requires a real DATABASE_URL.");
  }
}

const configuredAiApiKeys = parsed.data.AI_API_KEYS ?? parsed.data.AI_API_KEY;
const aiApiKeys = [...new Set((configuredAiApiKeys ?? "").split(",").map((key) => key.trim()).filter(Boolean))];

export const env = Object.freeze({
  ...parsed.data,
  aiApiKeys: Object.freeze(aiApiKeys),
  elevenLabsApiKeys,
  corsOrigins: Object.freeze(corsOrigins),
  isProduction: parsed.data.NODE_ENV === "production"
});
