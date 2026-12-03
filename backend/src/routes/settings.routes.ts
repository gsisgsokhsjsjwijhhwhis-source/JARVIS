import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { csrfProtection } from "../middleware/csrf.js";
import { getSettings, updateSettings } from "../controllers/settings.controller.js";

export const settingsRouter = Router();
settingsRouter.use(authenticate);
settingsRouter.get("/", getSettings);
settingsRouter.patch("/", csrfProtection, updateSettings);
