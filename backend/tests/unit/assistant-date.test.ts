import { describe, expect, it } from "vitest";
import { parseReminderText } from "../../src/services/assistant/reminder-parser.js";

describe("natural language reminder parser", () => {
  const reference = new Date("2026-11-24T10:00:00.000Z");

  it("recognizes a future date and time in Asia/Kolkata", () => {
    const result = parseReminderText("Remind me to submit my project tomorrow at 9 AM", "Asia/Kolkata", reference);
    expect(result?.title).toBe("submit my project");
    expect(result?.dueAt).toBeDefined();
    expect(result?.dueDate).toBeUndefined();
  });

  it("keeps a date-only reminder without inventing a time", () => {
    const result = parseReminderText("Remind me that meeting tomorrow", "Asia/Kolkata", reference);
    expect(result?.dueDate).toBe("2026-11-25");
    expect(result?.dueAt).toBeUndefined();
  });

  it("supports a spoken command beginning with set a reminder", () => {
    const result = parseReminderText("Set a reminder to call my mother tomorrow at 7 PM", "Asia/Kolkata", reference);
    expect(result?.title).toBe("call my mother");
    expect(result?.dueAt).toBeDefined();
    expect(result?.dueDate).toBeUndefined();
  });

  it("supports create reminder phrasing with a date only", () => {
    const result = parseReminderText("Create a reminder for submit assignment next Friday", "Asia/Kolkata", reference);
    expect(result?.title).toBe("submit assignment");
    expect(result?.dueDate).toBeDefined();
  });

  it("rejects a message without a clear date", () => {
    expect(parseReminderText("Remind me to call my friend sometime", "Asia/Kolkata", reference)).toBeNull();
  });
});
