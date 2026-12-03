import { env } from "./env.js";

type Level = "error" | "warn" | "info" | "debug";
const ranks: Record<Level, number> = { error: 0, warn: 1, info: 2, debug: 3 };
const configuredLevel: Level = env.LOG_LEVEL === "fatal" || env.LOG_LEVEL === "trace" ? "info" : env.LOG_LEVEL;

function redactValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactValue);
  if (!value || typeof value !== "object") {
    if (typeof value === "string" && value.length > 500) return value.slice(0, 500) + "[TRUNCATED]";
    return value;
  }
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (/authorization|cookie|token|secret|password|api.?key|database.?url/i.test(key)) result[key] = "[REDACTED]";
    else result[key] = redactValue(child);
  }
  return result;
}

function write(level: Level, message: string, context?: Record<string, unknown>): void {
  if (ranks[level] > ranks[configuredLevel]) return;
  const output = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(context ? { context: redactValue(context) } : {})
  });
  if (level === "error") console.error(output);
  else if (level === "warn") console.warn(output);
  else console.log(output);
}

export const logger = Object.freeze({
  error: (message: string, context?: Record<string, unknown>) => write("error", message, context),
  warn: (message: string, context?: Record<string, unknown>) => write("warn", message, context),
  info: (message: string, context?: Record<string, unknown>) => write("info", message, context),
  debug: (message: string, context?: Record<string, unknown>) => write("debug", message, context)
});
