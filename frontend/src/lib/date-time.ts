function offsetMinutesAt(instant: Date, timeZone: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(instant).find(part => part.type === "timeZoneName")?.value ?? "GMT";
  const match = name.match(/^GMT([+-])(\d{2}):(\d{2})$/);
  if (!match) return 0;
  const offset = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "+" ? offset : -offset;
}

export function localDateTimeToIso(localDate: string, localTime: string, timeZone: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate) || !/^\d{2}:\d{2}$/.test(localTime)) {
    throw new Error("Choose a valid date and time.");
  }
  const [year, month, day] = localDate.split("-").map(Number);
  const [hour, minute] = localTime.split(":").map(Number);
  const wallClockUtc = Date.UTC(year!, month! - 1, day!, hour!, minute!);
  const check = new Date(wallClockUtc);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() + 1 !== month ||
      check.getUTCDate() !== day || hour! > 23 || minute! > 59) {
    throw new Error("Choose a valid calendar date and time.");
  }
  let utcGuess = wallClockUtc;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    utcGuess = wallClockUtc - offsetMinutesAt(new Date(utcGuess), timeZone) * 60_000;
  }
  const result = new Date(utcGuess);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(result);
  const values = new Map(parts.map(part => [part.type, part.value]));
  const matches = values.get("year") === String(year).padStart(4, "0") &&
    values.get("month") === String(month).padStart(2, "0") &&
    values.get("day") === String(day).padStart(2, "0") &&
    values.get("hour") === String(hour).padStart(2, "0") &&
    values.get("minute") === String(minute).padStart(2, "0");
  if (!matches) throw new Error("That local time is not valid in " + timeZone + " due to a timezone clock change.");
  return result.toISOString();
}
