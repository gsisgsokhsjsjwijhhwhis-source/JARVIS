import { z } from "zod";
import { AppError } from "../../utils/app-error.js";
import { logger } from "../../config/logger.js";
import type { WeatherDay, WeatherLocation, WeatherProvider, WeatherResult } from "./weather-provider.interface.js";

const geoResultSchema = z.object({
  name: z.string(), latitude: z.number(), longitude: z.number(),
  country: z.string().optional(), admin1: z.string().optional(), timezone: z.string().optional()
});
const cache = new Map<string, { expiresAt: number; value: WeatherResult }>();
const CACHE_TTL_MS = 5 * 60 * 1000;
const ATTRIBUTION = "Weather data by Open-Meteo.com";

type JsonRecord = Record<string, unknown>;
function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function firstRecord(value: unknown): JsonRecord | undefined {
  return Array.isArray(value) && isRecord(value[0]) ? value[0] : undefined;
}
function textValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  const first = firstRecord(value);
  return first ? textValue(first.value) : undefined;
}
function numericValue(value: unknown, fallback?: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : (fallback ?? NaN);
}
function safeRecord(value: unknown): JsonRecord {
  return isRecord(value) ? value : {};
}

async function requestJson(url: URL, provider: "open-meteo" | "wttr.in" = "open-meteo"): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "JARVIS-Personal-Assistant/0.3 (weather lookup)" },
      signal: AbortSignal.timeout(10_000)
    });
  } catch {
    logger.warn("Weather provider connection failed", { provider, host: url.host });
    throw new AppError(503, "WEATHER_PROVIDER_UNAVAILABLE", "Weather data is temporarily unavailable.");
  }
  if (!response.ok) {
    logger.warn("Weather provider rejected request", { provider, host: url.host, upstreamStatus: response.status });
    throw new AppError(502, "WEATHER_PROVIDER_ERROR", "The weather provider returned an error.");
  }
  const text = await response.text();
  if (text.length > 1_000_000) throw new AppError(502, "WEATHER_RESPONSE_TOO_LARGE", "The weather provider returned an invalid response.");
  try { return JSON.parse(text) as unknown; }
  catch { throw new AppError(502, "WEATHER_RESPONSE_INVALID", "The weather provider returned invalid data."); }
}

export function weatherCodeToLabel(code: number): string {
  if (code === 0) return "Clear sky";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code === 85 || code === 86) return "Snow showers";
  if (code >= 95 && code <= 99) return "Thunderstorm";
  return "Weather conditions unavailable";
}
function finiteNumber(value: unknown, field: string): number {
  const parsed = numericValue(value);
  if (!Number.isFinite(parsed)) {
    throw new AppError(502, "WEATHER_RESPONSE_INVALID", "The weather provider omitted a valid " + field + ".");
  }
  return parsed;
}

async function geocode(location: string): Promise<WeatherLocation> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name: location, count: "1", language: "en", format: "json" }).toString();
  const raw = await requestJson(url);
  const parsed = z.object({ results: z.array(z.unknown()).optional() }).safeParse(raw);
  if (!parsed.success || !parsed.data.results?.length) {
    throw new AppError(404, "WEATHER_LOCATION_NOT_FOUND", "I could not find that location. Try a city and country.");
  }
  const result = geoResultSchema.safeParse(parsed.data.results[0]);
  if (!result.success) throw new AppError(404, "WEATHER_LOCATION_NOT_FOUND", "I could not find that location. Try a city and country.");
  return {
    name: result.data.name,
    ...(result.data.admin1 ? { admin1: result.data.admin1 } : {}),
    ...(result.data.country ? { country: result.data.country } : {}),
    latitude: result.data.latitude, longitude: result.data.longitude, timezone: result.data.timezone ?? "auto"
  };
}

function parseOpenMeteo(raw: unknown, place: WeatherLocation, forecastDays: number): WeatherResult {
  const body = z.object({
    current: z.record(z.string(), z.unknown()), daily: z.record(z.string(), z.unknown())
  }).safeParse(raw);
  if (!body.success) throw new AppError(502, "WEATHER_RESPONSE_INVALID", "The weather provider returned an unexpected forecast.");

  const current = body.data.current;
  const daily = body.data.daily;
  const dailyTimes = daily.time;
  const maxValues = daily.temperature_2m_max;
  const minValues = daily.temperature_2m_min;
  const probabilityValues = daily.precipitation_probability_max;
  const codeValues = daily.weather_code;

  if (typeof current.time !== "string" || !Array.isArray(dailyTimes) ||
      !Array.isArray(maxValues) || !Array.isArray(minValues) ||
      !Array.isArray(probabilityValues) || !Array.isArray(codeValues)) {
    throw new AppError(502, "WEATHER_RESPONSE_INVALID", "The weather provider returned incomplete forecast data.");
  }

  const dailyForecast: WeatherDay[] = dailyTimes.slice(0, forecastDays).map((date, index) => {
    const code = finiteNumber(codeValues[index], "weather code");
    const probability = probabilityValues[index];
    return {
      date: String(date),
      minimumC: finiteNumber(minValues[index], "minimum temperature"),
      maximumC: finiteNumber(maxValues[index], "maximum temperature"),
      precipitationProbabilityPercent: typeof probability === "number" && Number.isFinite(probability) ? probability : null,
      weatherCode: code, condition: weatherCodeToLabel(code)
    };
  });

  const currentCode = finiteNumber(current.weather_code, "current weather code");
  return {
    location: place,
    current: {
      observedAt: current.time,
      temperatureC: finiteNumber(current.temperature_2m, "temperature"),
      feelsLikeC: finiteNumber(current.apparent_temperature, "feels-like temperature"),
      humidityPercent: finiteNumber(current.relative_humidity_2m, "humidity"),
      windSpeedKmh: finiteNumber(current.wind_speed_10m, "wind speed"),
      precipitationMm: finiteNumber(current.precipitation, "precipitation"),
      weatherCode: currentCode, condition: weatherCodeToLabel(currentCode),
      isDay: finiteNumber(current.is_day, "day/night status") === 1
    },
    daily: dailyForecast, source: "Open-Meteo", retrievedAt: new Date().toISOString(), attribution: ATTRIBUTION
  };
}

function parseWttr(rawValue: unknown, requestedLocation: string, forecastDays: number): WeatherResult {
  // The backup API has both a flat and a nested data response shape.
  const outer = safeRecord(rawValue);
  const raw = isRecord(outer.data) ? { ...outer, ...outer.data } : outer;
  const current = firstRecord(raw.current_condition);
  const nearest = firstRecord(raw.nearest_area);
  const forecast = Array.isArray(raw.weather) ? raw.weather.filter(isRecord) : [];
  if (!current || forecast.length === 0) {
    throw new AppError(502, "WEATHER_RESPONSE_INVALID", "The backup weather provider returned incomplete data.");
  }

  const name = textValue(nearest?.areaName) ?? requestedLocation;
  const country = textValue(nearest?.country) ?? "Unknown country";
  const region = textValue(nearest?.region);
  const timezone = textValue(firstRecord(raw.time_zone)?.zone) ?? "auto";
  const location: WeatherLocation = {
    name, country, ...(region ? { admin1: region } : {}),
    latitude: numericValue(nearest?.latitude, 0),
    longitude: numericValue(nearest?.longitude, 0),
    timezone
  };

  const currentDescription = textValue(current.weatherDesc) ?? "Conditions unavailable";
  const currentCode = numericValue(current.weatherCode, 0);
  const days: WeatherDay[] = forecast.slice(0, forecastDays).map((day) => {
    const hourly = Array.isArray(day.hourly) ? day.hourly.filter(isRecord) : [];
    const representativeHour = hourly[4] ?? hourly[0] ?? {};
    const rainChances = hourly.map((hour) => numericValue(hour.chanceofrain, NaN)).filter(Number.isFinite);
    const code = numericValue(representativeHour.weatherCode, 0);
    return {
      date: String(day.date ?? new Date().toISOString().slice(0, 10)),
      minimumC: finiteNumber(day.mintempC, "minimum temperature"),
      maximumC: finiteNumber(day.maxtempC, "maximum temperature"),
      precipitationProbabilityPercent: rainChances.length ? Math.max(...rainChances) : null,
      weatherCode: code,
      condition: textValue(representativeHour.weatherDesc) ?? weatherCodeToLabel(code)
    };
  });

  return {
    location,
    current: {
      observedAt: String(current.localObsDateTime ?? current.observation_time ?? new Date().toISOString()),
      temperatureC: finiteNumber(current.temp_C, "temperature"),
      feelsLikeC: finiteNumber(current.FeelsLikeC, "feels-like temperature"),
      humidityPercent: finiteNumber(current.humidity, "humidity"),
      windSpeedKmh: finiteNumber(current.windspeedKmph, "wind speed"),
      precipitationMm: numericValue(current.precipMM, 0),
      weatherCode: currentCode,
      condition: currentDescription,
      isDay: String(current.isdaytime ?? "yes").toLowerCase() === "yes"
    },
    daily: days,
    source: "wttr.in",
    retrievedAt: new Date().toISOString(),
    attribution: "Weather data by wttr.in"
  };
}

export class OpenMeteoProvider implements WeatherProvider {
  async getForecast(location: string, days: number): Promise<WeatherResult> {
    const normalized = location.trim().replace(/\s+/g, " ");
    const forecastDays = Math.min(Math.max(days, 1), 7);
    const cacheKey = normalized.toLowerCase() + ":" + forecastDays;
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    try {
      const place = await geocode(normalized);
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.search = new URLSearchParams({
        latitude: String(place.latitude), longitude: String(place.longitude),
        current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m",
        daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
        forecast_days: String(forecastDays), timezone: place.timezone
      }).toString();
      const result = parseOpenMeteo(await requestJson(url), place, forecastDays);
      cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
      return result;
    } catch (primaryError) {
      logger.warn("Open-Meteo failed; trying the keyless backup weather provider", {
        errorCode: primaryError instanceof AppError ? primaryError.code : "WEATHER_UNKNOWN"
      });
    }

    const fallbackUrl = new URL("https://wttr.in/" + encodeURIComponent(normalized));
    fallbackUrl.searchParams.set("format", "j1");
    try {
      const fallback = parseWttr(await requestJson(fallbackUrl, "wttr.in"), normalized, Math.min(forecastDays, 3));
      cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: fallback });
      return fallback;
    } catch (fallbackError) {
      logger.error("Both weather providers failed", {
        primary: "open-meteo",
        fallback: "wttr.in",
        fallbackCode: fallbackError instanceof AppError ? fallbackError.code : "WEATHER_UNKNOWN"
      });
      throw new AppError(503, "WEATHER_PROVIDERS_UNAVAILABLE", "Weather is temporarily unavailable from both free providers. Please try again shortly.");
    }
  }
}
