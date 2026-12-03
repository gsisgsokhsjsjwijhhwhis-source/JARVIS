import { asyncHandler } from "../utils/async-handler.js";
import { requireUserId } from "../utils/auth-context.js";
import { getPrismaClient } from "../database/prisma.js";
import { AppError } from "../utils/app-error.js";
import { weatherQuerySchema, weatherForecastQuerySchema } from "../validators/weather.schema.js";
import { getWeather } from "../services/weather/weather.service.js";

async function resolveLocation(userId: string, requested?: string): Promise<string> {
  if (requested) return requested;
  const settings = await getPrismaClient().settings.findUnique({ where: { userId }, select: { preferredLocation: true } });
  if (!settings?.preferredLocation) {
    throw new AppError(400, "WEATHER_LOCATION_REQUIRED", "Choose a preferred city in Settings or provide a location query.");
  }
  return settings.preferredLocation;
}
export const getCurrentWeather = asyncHandler(async (req, res) => {
  const query = weatherQuerySchema.parse(req.query);
  const result = await getWeather(await resolveLocation(requireUserId(req), query.location), 2);
  res.status(200).json({
    data: { location: result.location, current: result.current, source: result.source, attribution: result.attribution, retrievedAt: result.retrievedAt },
    meta: { requestId: req.requestId }
  });
});
export const getWeatherForecast = asyncHandler(async (req, res) => {
  const query = weatherForecastQuerySchema.parse(req.query);
  const result = await getWeather(await resolveLocation(requireUserId(req), query.location), query.days);
  res.status(200).json({
    data: { location: result.location, daily: result.daily, source: result.source, attribution: result.attribution, retrievedAt: result.retrievedAt },
    meta: { requestId: req.requestId }
  });
});
