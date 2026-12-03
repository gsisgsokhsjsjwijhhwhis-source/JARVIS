import { describe, expect, it } from "vitest";
import { assertExactlyOneReminderSchedule } from "../../src/utils/reminder-schedule.js";

describe("reminder schedule invariant", () => {
  it("accepts a date-time reminder", () => {
    expect(() => assertExactlyOneReminderSchedule(new Date("2026-11-25T09:00:00Z"), null)).not.toThrow();
  });
  it("accepts a date-only reminder", () => {
    expect(() => assertExactlyOneReminderSchedule(null, new Date("2026-11-25T00:00:00Z"))).not.toThrow();
  });
  it("rejects an unscheduled reminder", () => {
    expect(() => assertExactlyOneReminderSchedule(null, null)).toThrowError(/exactly one/);
  });
  it("rejects a reminder with both schedule forms", () => {
    expect(() => assertExactlyOneReminderSchedule(new Date(), new Date())).toThrowError(/exactly one/);
  });
});
