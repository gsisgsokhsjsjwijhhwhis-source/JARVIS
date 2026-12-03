import { Router } from "express";
import { checkDatabaseConnection } from "../database/prisma.js";
import { logger } from "../config/logger.js";

export const healthRouter = Router();

healthRouter.get("/", (req, res) => {
  res.status(200).json({ data: { status: "ok" }, meta: { requestId: req.requestId } });
});

healthRouter.get("/ready", async (req, res) => {
  try {
    await checkDatabaseConnection();
    res.status(200).json({
      data: { status: "ready", checks: { database: "ok" } },
      meta: { requestId: req.requestId }
    });
  } catch (error) {
    logger.warn("Readiness check failed", {
      requestId: req.requestId,
      errorName: error instanceof Error ? error.name : "UnknownError"
    });
    res.status(503).json({
      data: { status: "not_ready", checks: { database: "unavailable" } },
      meta: { requestId: req.requestId }
    });
  }
});
