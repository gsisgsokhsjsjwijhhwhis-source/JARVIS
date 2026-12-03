import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticate } from "../middleware/authenticate.js";
import { getOverview, getStock } from "../controllers/markets.controller.js";
export const marketsRouter = Router();
const marketLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });
marketsRouter.use(authenticate, marketLimit);
marketsRouter.get("/overview", getOverview);
marketsRouter.get("/stocks/:symbol", getStock);
