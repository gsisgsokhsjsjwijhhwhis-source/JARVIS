import type { Request } from "express";
import { AppError } from "./app-error.js";

export function requireUserId(req: Request): string {
  if (!req.auth?.userId) throw new AppError(401, "UNAUTHENTICATED", "Sign in is required.");
  return req.auth.userId;
}
