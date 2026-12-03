import { createHash } from "node:crypto";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { getPrismaClient } from "../../database/prisma.js";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/app-error.js";
import { constantTimeEqual, hmac, randomToken, sessionSecret, sha256 } from "../../utils/crypto.js";

interface OAuthState {
  state: string;
  nonce: string;
  verifier: string;
  issuedAt: number;
}

let oauthClient: OAuth2Client | undefined;

function getOAuthClient(): OAuth2Client {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new AppError(503, "GOOGLE_AUTH_NOT_CONFIGURED", "Google sign-in is not configured.");
  }
  if (!oauthClient) {
    oauthClient = new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_CALLBACK_URL);
  }
  return oauthClient;
}

function signState(value: OAuthState): string {
  const payload = Buffer.from(JSON.stringify(value)).toString("base64url");
  return payload + "." + hmac("oauth:" + payload);
}

function verifyStateCookie(cookieValue: string): OAuthState {
  const parts = cookieValue.split(".");
  const payload = parts[0] ?? "";
  const signature = parts[1] ?? "";
  if (parts.length !== 2 || !constantTimeEqual(signature, hmac("oauth:" + payload))) {
    throw new AppError(400, "OAUTH_STATE_INVALID", "The sign-in request could not be verified.");
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    throw new AppError(400, "OAUTH_STATE_INVALID", "The sign-in request could not be verified.");
  }

  const value = decoded as Partial<OAuthState>;
  if (
    typeof value.state !== "string" ||
    typeof value.nonce !== "string" ||
    typeof value.verifier !== "string" ||
    typeof value.issuedAt !== "number" ||
    Date.now() - value.issuedAt > 10 * 60 * 1000 ||
    value.issuedAt > Date.now() + 30_000
  ) {
    throw new AppError(400, "OAUTH_STATE_EXPIRED", "The sign-in request expired. Please try again.");
  }
  return value as OAuthState;
}

export function createGoogleAuthorizationRequest(): { url: string; signedState: string } {
  sessionSecret();
  const state: OAuthState = {
    state: randomToken(32),
    nonce: randomToken(32),
    verifier: randomToken(48),
    issuedAt: Date.now()
  };
  const challenge = createHash("sha256").update(state.verifier).digest("base64url");
  const url = getOAuthClient().generateAuthUrl({
    access_type: "online",
    scope: ["openid", "email", "profile"],
    prompt: "select_account",
    state: state.state,
    nonce: state.nonce,
    code_challenge: challenge,
    code_challenge_method: CodeChallengeMethod.S256
  });
  return { url, signedState: signState(state) };
}

export async function completeGoogleAuthorization(
  code: string,
  stateParam: string,
  signedState: string
): Promise<{ sessionToken: string; csrfToken: string; userId: string }> {
  const state = verifyStateCookie(signedState);
  if (!constantTimeEqual(state.state, stateParam)) {
    throw new AppError(400, "OAUTH_STATE_INVALID", "The sign-in request could not be verified.");
  }

  const client = getOAuthClient();
  const { tokens } = await client.getToken({ code, codeVerifier: state.verifier });
  if (!tokens.id_token) {
    throw new AppError(401, "GOOGLE_ID_TOKEN_MISSING", "Google did not return a valid identity token.");
  }

  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: env.GOOGLE_CLIENT_ID! });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email || payload.email_verified !== true || payload.nonce !== state.nonce) {
    throw new AppError(401, "GOOGLE_IDENTITY_INVALID", "Google account verification failed.");
  }

  const email = payload.email.trim().toLowerCase();
  const prisma = getPrismaClient();
  const user = await prisma.$transaction(async (tx) => {
    const existingAccount = await tx.account.findUnique({
      where: { provider_providerAccountId: { provider: "google", providerAccountId: payload.sub! } }
    });

    if (existingAccount) {
      return tx.user.update({
        where: { id: existingAccount.userId },
        data: {
          email,
          emailVerifiedAt: new Date(),
          ...(payload.name !== undefined ? { displayName: payload.name } : {}),
          ...(payload.picture !== undefined ? { avatarUrl: payload.picture } : {})
        }
      });
    }

    const existingEmail = await tx.user.findUnique({ where: { email } });
    if (existingEmail) {
      throw new AppError(
        409,
        "ACCOUNT_LINK_REQUIRED",
        "An account already exists for this email. Sign in with its linked provider or complete a separate account-linking flow."
      );
    }

    const newUser = await tx.user.create({
      data: {
        email,
        emailVerifiedAt: new Date(),
        displayName: payload.name ?? null,
        avatarUrl: payload.picture ?? null
      }
    });
    await tx.account.create({
      data: { userId: newUser.id, provider: "google", providerAccountId: payload.sub! }
    });
    return newUser;
  });

  const sessionToken = randomToken(32);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const session = await prisma.session.create({
    data: { userId: user.id, tokenHash: sha256(sessionToken), expiresAt }
  });

  return { sessionToken, csrfToken: hmac(sessionToken), userId: session.userId };
}

export async function revokeSession(userId: string, sessionId: string): Promise<void> {
  await getPrismaClient().session.updateMany({
    where: { id: sessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() }
  });
}

export async function getAuthenticatedUser(userId: string) {
  const user = await getPrismaClient().user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, displayName: true, avatarUrl: true, timezone: true, createdAt: true }
  });
  if (!user) throw new AppError(401, "UNAUTHENTICATED", "The account is unavailable.");
  return user;
}
