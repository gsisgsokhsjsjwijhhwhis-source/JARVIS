import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { csrfProtection } from "../middleware/csrf.js";
import { listReminders, createReminder, updateReminder, deleteReminder } from "../controllers/reminders.controller.js";

export const remindersRouter = Router();
remindersRouter.use(authenticate);
remindersRouter.get("/", listReminders);
remindersRouter.post("/", csrfProtection, createReminder);
remindersRouter.patch("/:id", csrfProtection, updateReminder);
remindersRouter.delete("/:id", csrfProtection, deleteReminder);
