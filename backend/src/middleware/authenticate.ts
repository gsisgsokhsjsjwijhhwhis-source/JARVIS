import type { RequestHandler } from "express";
import { getPrismaClient } from "../database/prisma.js";
import { sha256 } from "../utils/crypto.js";
import { AppError } from "../utils/app-error.js";

export const authenticate: RequestHandler = (req, _res, next) => {
  const token = req.cookies?.jarvis_session;
  if (typeof token !== "string" || token.length < 30 || token.length > 200) {
    next(new AppError(401, "UNAUTHENTICATED", "Sign in is required."));
    return;
  }

  void (async () => {
    const session = await getPrismaClient().session.findFirst({
      where: { tokenHash: sha256(token), revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userId: true }
    });
    if (!session) throw new AppError(401, "UNAUTHENTICATED", "Your session is invalid or expired.");
    req.auth = { userId: session.userId, sessionId: session.id };
  })().then(() => next()).catch(next);
};
