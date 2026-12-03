import { describe, expect, it } from "vitest";
import { formatDate } from "../src/lib/format";

describe("date formatting", () => {
  it("keeps a date-only reminder on the same calendar day in negative-offset zones", () => {
    expect(formatDate("2026-11-25", "America/Los_Angeles")).toContain("25");
  });
  it("formats timestamp values in the selected account timezone", () => {
    expect(formatDate("2026-11-25T03:30:00.000Z", "Asia/Kolkata")).toContain("25");
  });
});
