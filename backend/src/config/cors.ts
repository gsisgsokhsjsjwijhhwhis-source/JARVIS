import cors from "cors";
import { env } from "./env.js";
import { AppError } from "../utils/app-error.js";

const allowedOrigins = new Set(env.corsOrigins);

export const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new AppError(403, "CORS_ORIGIN_DENIED", "This origin is not allowed."));
  },
  credentials: true,
  methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-Request-Id", "X-CSRF-Token"],
  maxAge: 600
});
