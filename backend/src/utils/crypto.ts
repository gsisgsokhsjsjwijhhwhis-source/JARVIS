import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { AppError } from "./app-error.js";

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sessionSecret(): string {
  const secret = env.SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32 || secret.startsWith("REPLACE_")) {
    throw new AppError(503, "AUTH_NOT_CONFIGURED", "Authentication is not configured by the server owner.");
  }
  return secret;
}

export function hmac(value: string): string {
  return createHmac("sha256", sessionSecret()).update(value).digest("base64url");
}

export function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
