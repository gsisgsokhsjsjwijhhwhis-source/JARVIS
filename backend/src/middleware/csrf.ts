import type { RequestHandler } from "express";
import { constantTimeEqual, hmac } from "../utils/crypto.js";
import { AppError } from "../utils/app-error.js";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (safeMethods.has(req.method)) {
    next();
    return;
  }

  const sessionToken = req.cookies?.jarvis_session;
  const csrfHeader = req.get("X-CSRF-Token");

  if (typeof sessionToken !== "string" || typeof csrfHeader !== "string") {
    next(new AppError(403, "CSRF_VALIDATION_FAILED", "The request could not be verified."));
    return;
  }

  try {
    const expected = hmac(sessionToken);
    if (!constantTimeEqual(csrfHeader, expected)) {
      throw new AppError(403, "CSRF_VALIDATION_FAILED", "The request could not be verified.");
    }
    next();
  } catch (error) {
    next(error);
  }
};
