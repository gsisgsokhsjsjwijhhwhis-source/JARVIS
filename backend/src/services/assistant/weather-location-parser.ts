const relativeDatePattern = /\b(?:today|tomorrow|tonight|now|currently|this\s+(?:morning|afternoon|evening|week|weekend)|(?:next|coming)\s+(?:week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/giu;
const weekdayPattern = /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/giu;
const relativeDurationPattern = /\b(?:in|after)\s+\d+\s+(?:minutes?|hours?|days?|weeks?)\b/giu;
const clockTimePattern = /\b(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)\b/giu;

export function extractWeatherLocation(message: string): string | undefined {
  const withoutRelativeDate = message
    .replace(relativeDatePattern, " ")
    .replace(weekdayPattern, " ")
    .replace(relativeDurationPattern, " ")
    .replace(clockTimePattern, " ")
    .replace(/\s+/g, " ")
    .trim();

  const match = withoutRelativeDate.match(/\b(?:in|for|at)\s+([\p{L}][\p{L}\p{M} .,'-]{1,60})\s*[?.!]*$/iu);
  const location = match?.[1]?.replace(/[.,!?]+$/g, "").trim() || undefined;
  return location?.replace(/^Bangalore\b/i, "Bengaluru");
}
