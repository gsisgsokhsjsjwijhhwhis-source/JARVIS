import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticate } from "../middleware/authenticate.js";
import { getCurrentWeather, getWeatherForecast } from "../controllers/weather.controller.js";
export const weatherRouter = Router();
const weatherLimit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });
weatherRouter.use(authenticate, weatherLimit);
weatherRouter.get("/current", getCurrentWeather);
weatherRouter.get("/forecast", getWeatherForecast);
