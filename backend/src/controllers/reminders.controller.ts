import { z } from "zod";
import { asyncHandler } from "../utils/async-handler.js";
import { requireUserId } from "../utils/auth-context.js";
import { createReminderSchema, updateReminderSchema } from "../validators/reminder.schema.js";
import * as reminderService from "../services/reminders/reminders.service.js";

const idSchema = z.string().uuid();
export const listReminders = asyncHandler(async (req, res) => {
  const data = await reminderService.listReminders(requireUserId(req));
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
export const createReminder = asyncHandler(async (req, res) => {
  const input = createReminderSchema.parse(req.body);
  const data = await reminderService.createReminder(requireUserId(req), input);
  res.status(201).json({ data, meta: { requestId: req.requestId } });
});
export const updateReminder = asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const input = updateReminderSchema.parse(req.body);
  const data = await reminderService.updateReminder(requireUserId(req), id, input);
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
export const deleteReminder = asyncHandler(async (req, res) => {
  await reminderService.deleteReminder(requireUserId(req), idSchema.parse(req.params.id));
  res.status(204).send();
});
