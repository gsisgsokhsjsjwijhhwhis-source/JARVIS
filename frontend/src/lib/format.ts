export function formatDate(value: string | null | undefined, timeZone?: string): string {
  if (!value) return "Not scheduled";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(dateOnly ? value + "T12:00:00.000Z" : value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    ...(dateOnly ? { timeZone: "UTC" } : timeZone ? { timeZone } : {})
  }).format(date);
}
export function formatDateTime(value: string | null | undefined, timeZone?: string): string {
  if (!value) return "All day";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Time unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", ...(timeZone ? { timeZone } : {})
  }).format(date);
}
export function celsiusToFahrenheit(value: number): number { return value * 9 / 5 + 32; }
export function safeExternalUrl(value: string): string | null {
  try { const url = new URL(value); return url.protocol === "https:" ? url.toString() : null; }
  catch { return null; }
}
export function initials(value: string | null | undefined): string {
  const parts = (value ?? "JARVIS User").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "JU";
}
