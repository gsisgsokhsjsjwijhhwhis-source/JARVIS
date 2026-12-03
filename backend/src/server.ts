import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { disconnectDatabase } from "./database/prisma.js";

const server = createServer(createApp());

server.listen(env.PORT, () => {
  logger.info("JARVIS backend listening", { port: env.PORT, environment: env.NODE_ENV });
  // Report readiness metadata only. Never log provider credential values or fragments.
  logger.info("Google OAuth environment check", {
    clientIdConfigured: Boolean(env.GOOGLE_CLIENT_ID),
    clientCredentialConfigured: Boolean(env.GOOGLE_CLIENT_SECRET)
  });
  logger.info("AI provider environment check", {
    provider: env.AI_PROVIDER,
    baseUrlConfigured: Boolean(env.AI_BASE_URL),
    textModelConfigured: Boolean(env.AI_MODEL),
    credentialPoolConfigured: env.aiApiKeys.length > 0,
    credentialPoolSize: env.aiApiKeys.length,
    speechModelConfigured: Boolean(env.AI_TTS_MODEL),
    speechVoiceConfigured: Boolean(env.AI_TTS_VOICE)
  });
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("Shutdown signal received", { signal });

  const forcedExit = setTimeout(() => {
    logger.error("Graceful shutdown timed out");
    process.exit(1);
  }, 10_000);
  forcedExit.unref();

  server.close(async (error) => {
    try {
      await disconnectDatabase();
      if (error) {
        logger.error("HTTP server shutdown failed", { errorName: error.name });
        process.exitCode = 1;
      }
    } catch (disconnectError) {
      logger.error("Database shutdown failed", {
        errorName: disconnectError instanceof Error ? disconnectError.name : "UnknownError"
      });
      process.exitCode = 1;
    } finally {
      clearTimeout(forcedExit);
    }
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
