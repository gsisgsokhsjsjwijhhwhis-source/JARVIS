import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { corsMiddleware } from "./config/cors.js";
import { env } from "./config/env.js";
import { API_PREFIX, MAX_JSON_BODY_BYTES } from "./constants/app.constants.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { globalRateLimit } from "./middleware/rate-limit.js";
import { notFoundHandler } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";
import { apiRouter } from "./routes/index.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY_HOPS);

  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(corsMiddleware);
  app.use(cookieParser());
  app.use(express.json({ limit: MAX_JSON_BODY_BYTES, strict: true }));
  app.use(globalRateLimit);

  app.get("/", (req, res) => {
    res.status(200).json({
      data: { name: "JARVIS Backend", status: "running" },
      meta: { requestId: req.requestId }
    });
  });

  app.use(API_PREFIX, apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
