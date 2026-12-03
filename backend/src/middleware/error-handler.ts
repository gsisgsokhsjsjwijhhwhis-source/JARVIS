import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/app-error.js";
import { logger } from "../config/logger.js";

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  if (res.headersSent) return;
  if (error instanceof ZodError) {
    res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "The request is invalid.", requestId: req.requestId } });
    return;
  }
  if (error instanceof AppError) {
    // Record provider failure codes for diagnosis without logging user text or credentials.
    if (error.statusCode >= 500 && /^(AI_|VOICE_|WEATHER_|NEWS_)/.test(error.code)) {
      logger.warn("External provider request failed", {
        requestId: req.requestId,
        errorCode: error.code,
        statusCode: error.statusCode
      });
    }
    res.status(error.statusCode).json({ error: { code: error.code, message: error.message, requestId: req.requestId } });
    return;
  }
  const candidate = error as { type?: unknown } | null;
  if (candidate?.type === "entity.too.large") {
    res.status(413).json({ error: { code: "PAYLOAD_TOO_LARGE", message: "The request body is too large.", requestId: req.requestId } });
    return;
  }
  if (candidate?.type === "entity.parse.failed") {
    res.status(400).json({ error: { code: "INVALID_JSON", message: "The request body must contain valid JSON.", requestId: req.requestId } });
    return;
  }
  logger.error("Unhandled request error", {
    requestId: req.requestId,
    errorName: error instanceof Error ? error.name : "UnknownError"
  });
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred.", requestId: req.requestId } });
};
