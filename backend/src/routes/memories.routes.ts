import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { csrfProtection } from "../middleware/csrf.js";
import { listMemories, createMemory, updateMemory, deleteMemory } from "../controllers/memories.controller.js";

export const memoriesRouter = Router();
memoriesRouter.use(authenticate);
memoriesRouter.get("/", listMemories);
memoriesRouter.post("/", csrfProtection, createMemory);
memoriesRouter.patch("/:id", csrfProtection, updateMemory);
memoriesRouter.delete("/:id", csrfProtection, deleteMemory);
