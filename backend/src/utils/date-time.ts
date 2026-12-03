function getOffsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(date);
  const value = parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = value.match(/^GMT([+-])(\d{2}):(\d{2})$/);
  if (!match) return 0;
  const amount = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "+" ? amount : -amount;
}

export function getDateInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return [values.get("year"), values.get("month"), values.get("day")].join("-");
}

export function addDaysToDateOnly(dateOnly: string, days: number): string {
  const [year, month, day] = dateOnly.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day! + days));
  return [date.getUTCFullYear(), String(date.getUTCMonth() + 1).padStart(2, "0"), String(date.getUTCDate()).padStart(2, "0")].join("-");
}

export function localMidnightToUtc(dateOnly: string, timeZone: string): Date {
  const [year, month, day] = dateOnly.split("-").map(Number);
  let utcGuess = Date.UTC(year!, month! - 1, day!);
  // Iterate to converge on the UTC instant that corresponds to local midnight.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const offset = getOffsetMinutes(new Date(utcGuess), timeZone);
    const next = Date.UTC(year!, month! - 1, day!) - offset * 60_000;
    if (next === utcGuess) break;
    utcGuess = next;
  }
  return new Date(utcGuess);
}

export function formatDateOnly(dateOnly: string, timeZone: string): string {
  const [year, month, day] = dateOnly.split("-").map(Number);
  const utcDate = new Date(Date.UTC(year!, month! - 1, day!, 12, 0, 0));
  return new Intl.DateTimeFormat("en-IN", { timeZone, dateStyle: "long" }).format(utcDate);
}

export function formatInstant(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}
