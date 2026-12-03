import { describe, expect, it } from "vitest";
import { addDaysToDateOnly, getDateInTimeZone, localMidnightToUtc } from "../../src/utils/date-time.js";

describe("timezone-aware date helpers", () => {
  it("gets the current local date in Asia/Kolkata", () => {
    expect(getDateInTimeZone(new Date("2026-11-24T20:00:00.000Z"), "Asia/Kolkata")).toBe("2026-11-25");
  });

  it("adds calendar days without timezone drift", () => {
    expect(addDaysToDateOnly("2026-11-30", 1)).toBe("2026-12-01");
  });

  it("maps Asia/Kolkata local midnight to the correct UTC instant", () => {
    expect(localMidnightToUtc("2026-11-25", "Asia/Kolkata").toISOString()).toBe("2026-11-24T18:30:00.000Z");
  });
});
