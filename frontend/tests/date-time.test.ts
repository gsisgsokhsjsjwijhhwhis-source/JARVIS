import { describe, expect, it } from "vitest";
import { localDateTimeToIso } from "../src/lib/date-time";

describe("timezone-aware reminder conversion", () => {
  it("converts Asia/Kolkata local wall time to UTC", () => {
    expect(localDateTimeToIso("2026-11-25", "09:00", "Asia/Kolkata")).toBe("2026-11-25T03:30:00.000Z");
  });
  it("rejects impossible calendar dates", () => {
    expect(() => localDateTimeToIso("2026-02-31", "09:00", "Asia/Kolkata")).toThrow();
  });
  it("rejects invalid local time values", () => {
    expect(() => localDateTimeToIso("2026-11-25", "25:80", "Asia/Kolkata")).toThrow();
  });
  it("rejects local times skipped by daylight-saving changes", () => {
    expect(() => localDateTimeToIso("2026-03-08", "02:30", "America/New_York")).toThrow();
  });
});
