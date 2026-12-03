import { AppError } from "./app-error.js";

export function assertExactlyOneReminderSchedule(dueAt: Date | null, dueDate: Date | null): void {
  if (Boolean(dueAt) === Boolean(dueDate)) {
    throw new AppError(400, "REMINDER_SCHEDULE_INVALID", "A reminder must have exactly one scheduled date or date-time.");
  }
}
