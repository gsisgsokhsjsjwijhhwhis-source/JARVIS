import * as chrono from "chrono-node";

export interface ParsedReminder {
  title: string;
  dueAt?: string;
  dueDate?: string;
}

function getTimezoneOffsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(date);
  const value = parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = value.match(/^GMT([+-])(\d{2}):(\d{2})$/);
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "+" ? minutes : -minutes;
}

function hasCertainDate(result: chrono.ParsedResult): boolean {
  return result.start.isCertain("day") || result.start.isCertain("weekday") ||
    result.start.isCertain("month") || result.start.isCertain("year");
}

function makeTitleWithoutDate(text: string, index: number, matchedText: string): string {
  return (text.slice(0, index) + " " + text.slice(index + matchedText.length))
    .replace(/^\s*to\s+/i, "")
    .replace(/\b(on|at|for|by)\s*$/i, "")
    .replace(/^[\s,;:]+|[\s,;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}

export function parseReminderText(
  message: string,
  timeZone: string,
  referenceInstant = new Date()
): ParsedReminder | null {
  const stripped = message
    .replace(/^\s*(?:please\s+)?(?:remind\s+me\s+(?:to\s+|that\s+|about\s+)?|(?:set|create|add|schedule)\s+(?:a\s+)?reminder\s*(?:to\s+|for\s+|about\s+)?)/i, "")
    .trim();
  if (!stripped) return null;

  const initialOffset = getTimezoneOffsetMinutes(referenceInstant, timeZone);
  let parsed = chrono.parse(stripped, { instant: referenceInstant, timezone: initialOffset }, { forwardDate: true })[0];
  if (!parsed || !hasCertainDate(parsed)) return null;

  // Reparse with the target date's offset to account for daylight-saving changes.
  const targetOffset = getTimezoneOffsetMinutes(parsed.date(), timeZone);
  parsed = chrono.parse(stripped, { instant: referenceInstant, timezone: targetOffset }, { forwardDate: true })[0] ?? parsed;
  if (!hasCertainDate(parsed)) return null;

  const title = makeTitleWithoutDate(stripped, parsed.index, parsed.text);
  if (!title) return null;

  if (parsed.start.isCertain("hour") || parsed.start.isCertain("minute")) {
    const dueAt = parsed.date();
    if (!Number.isFinite(dueAt.getTime()) || dueAt.getTime() <= referenceInstant.getTime()) return null;
    return { title, dueAt: dueAt.toISOString() };
  }

  const year = parsed.start.get("year");
  const month = parsed.start.get("month");
  const day = parsed.start.get("day");
  if (!year || !month || !day) return null;

  const dueDate = [String(year).padStart(4, "0"), String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
  const check = new Date(0);
  check.setUTCHours(0, 0, 0, 0);
  check.setUTCFullYear(year, month - 1, day);
  if (!Number.isFinite(check.getTime()) || check.getUTCFullYear() !== year ||
      check.getUTCMonth() + 1 !== month || check.getUTCDate() !== day) return null;

  const todayParts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(referenceInstant);
  const todayValues = new Map(todayParts.map((part) => [part.type, part.value]));
  const localToday = [todayValues.get("year"), todayValues.get("month"), todayValues.get("day")].join("-");
  if (dueDate < localToday) return null;

  return { title, dueDate };
}
