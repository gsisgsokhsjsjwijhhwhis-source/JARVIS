import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticate } from "../middleware/authenticate.js";
import { getNews } from "../controllers/news.controller.js";
export const newsRouter = Router();
const newsLimit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false });
newsRouter.use(authenticate, newsLimit);
newsRouter.get("/", getNews);
