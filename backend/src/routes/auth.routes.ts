import { Router } from "express";
import rateLimit from "express-rate-limit";
import { googleStart, googleCallback, logout, me, getCsrfToken } from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { csrfProtection } from "../middleware/csrf.js";

export const authRouter = Router();
const oauthLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false
});
authRouter.get("/google", oauthLimit, googleStart);
authRouter.get("/google/callback", oauthLimit, googleCallback);
authRouter.get("/me", authenticate, me);
authRouter.get("/csrf", authenticate, getCsrfToken);
authRouter.post("/logout", authenticate, csrfProtection, logout);
