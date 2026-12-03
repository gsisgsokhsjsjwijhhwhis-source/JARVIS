import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { csrfProtection } from "../middleware/csrf.js";
import { assistantRateLimit, assistantSpeechRateLimit } from "../middleware/rate-limit.js";
import { chat, speak, voiceStatus } from "../controllers/assistant.controller.js";

export const assistantRouter = Router();
assistantRouter.use(authenticate);
assistantRouter.get("/voice/status", voiceStatus);
assistantRouter.post("/chat", assistantRateLimit, csrfProtection, chat);
assistantRouter.post("/speech", assistantSpeechRateLimit, csrfProtection, speak);
