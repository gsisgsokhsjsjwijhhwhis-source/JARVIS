import { describe, expect, it } from "vitest";
import { createReminderSchema } from "../../src/validators/reminder.schema.js";

describe("reminder input validation", () => {
  it("accepts a date-only reminder without inventing a time", () => {
    const result = createReminderSchema.safeParse({
      title: "College submission",
      dueDate: "2026-11-25",
      timeZone: "Asia/Kolkata"
    });
    expect(result.success).toBe(true);
  });

  it("accepts an exact timestamp with an explicit timezone offset", () => {
    const result = createReminderSchema.safeParse({
      title: "Appointment",
      dueAt: "2026-11-25T09:00:00+05:30",
      timeZone: "Asia/Kolkata"
    });
    expect(result.success).toBe(true);
  });

  it("rejects reminders that provide both date and timestamp", () => {
    const result = createReminderSchema.safeParse({
      title: "Ambiguous",
      dueAt: "2026-11-25T09:00:00+05:30",
      dueDate: "2026-11-25",
      timeZone: "Asia/Kolkata"
    });
    expect(result.success).toBe(false);
  });

  it("rejects timestamps without an explicit timezone", () => {
    const result = createReminderSchema.safeParse({
      title: "Ambiguous time",
      dueAt: "2026-11-25T09:00:00",
      timeZone: "Asia/Kolkata"
    });
    expect(result.success).toBe(false);
  });

  it("rejects impossible calendar dates", () => {
    const result = createReminderSchema.safeParse({
      title: "Bad date",
      dueDate: "2026-02-31",
      timeZone: "Asia/Kolkata"
    });
    expect(result.success).toBe(false);
  });
});
