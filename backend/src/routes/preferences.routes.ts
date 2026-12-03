import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { csrfProtection } from "../middleware/csrf.js";
import { listPreferences, setPreference, deletePreference } from "../controllers/preferences.controller.js";

export const preferencesRouter = Router();
preferencesRouter.use(authenticate);
preferencesRouter.get("/", listPreferences);
preferencesRouter.put("/:key", csrfProtection, setPreference);
preferencesRouter.delete("/:key", csrfProtection, deletePreference);
