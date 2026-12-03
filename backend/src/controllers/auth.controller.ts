import type { CookieOptions, RequestHandler } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";
import { hmac } from "../utils/crypto.js";
import { env } from "../config/env.js";
import { requireUserId } from "../utils/auth-context.js";
import {
  completeGoogleAuthorization,
  createGoogleAuthorizationRequest,
  getAuthenticatedUser,
  revokeSession
} from "../services/auth/auth.service.js";

const oauthCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax",
  path: "/api/v1/auth",
  maxAge: 10 * 60 * 1000
};
const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000
};

export const googleStart: RequestHandler = (_req, res, next) => {
  try {
    const result = createGoogleAuthorizationRequest();
    res.cookie("jarvis_oauth_state", result.signedState, oauthCookieOptions);
    res.redirect(result.url);
  } catch (error) {
    next(error);
  }
};

export const googleCallback = asyncHandler(async (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code : undefined;
  const state = typeof req.query.state === "string" ? req.query.state : undefined;
  const signedState = req.cookies?.jarvis_oauth_state;
  res.clearCookie("jarvis_oauth_state", { path: "/api/v1/auth" });

  if (!code || !state || typeof signedState !== "string") {
    const oauthError = typeof req.query.error === "string" ? req.query.error : undefined;
    throw new AppError(400, "OAUTH_CALLBACK_INVALID", oauthError ? "Google sign-in was cancelled or denied." : "The sign-in response is incomplete. Please try again.");
  }

  const result = await completeGoogleAuthorization(code, state, signedState);
  res.cookie("jarvis_session", result.sessionToken, sessionCookieOptions);
  res.redirect(new URL("/dashboard", env.APP_ORIGIN).toString());
});

export const getCsrfToken = asyncHandler(async (req, res) => {
  requireUserId(req);
  const sessionToken = req.cookies?.jarvis_session;
  if (typeof sessionToken !== "string") {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in is required.");
  }
  res.status(200).json({
    data: { csrfToken: hmac(sessionToken) },
    meta: { requestId: req.requestId }
  });
});

export const logout = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const sessionId = req.auth?.sessionId;
  if (sessionId) await revokeSession(userId, sessionId);
  res.clearCookie("jarvis_session", { path: "/", secure: env.isProduction, sameSite: "lax" });
  res.status(204).send();
});

export const me = asyncHandler(async (req, res) => {
  const user = await getAuthenticatedUser(requireUserId(req));
  res.status(200).json({ data: user, meta: { requestId: req.requestId } });
});
