import { AppError } from "../../utils/app-error.js";
import { env } from "../../config/env.js";
import type { AiMessage, AiProvider } from "./ai-provider.interface.js";

let nextApiKeyIndex = 0;

export class OpenAiCompatibleProvider implements AiProvider {
  async generateReply(messages: AiMessage[]): Promise<string> {
    const apiKeys = env.aiApiKeys;
    if (env.AI_PROVIDER !== "openai-compatible" || apiKeys.length === 0 || !env.AI_MODEL) {
      throw new AppError(503, "AI_NOT_CONFIGURED", "Configure AI_PROVIDER, AI_MODEL and AI_API_KEYS to enable general AI conversations.");
    }

    const base = new URL(env.AI_BASE_URL);
    const localHttpAllowed = env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(base.hostname);
    if (base.protocol !== "https:" && !(base.protocol === "http:" && localHttpAllowed)) {
      throw new AppError(500, "AI_PROVIDER_URL_INVALID", "The configured AI provider must use HTTPS.");
    }

    const endpoint = base.toString().replace(/\/+$/, "") + "/chat/completions";
    const startIndex = nextApiKeyIndex % apiKeys.length;
    nextApiKeyIndex = (startIndex + 1) % apiKeys.length;
    let rateLimitedKeySeen = false;
    let rejectedKeySeen = false;

    for (let offset = 0; offset < apiKeys.length; offset += 1) {
      const keyIndex = (startIndex + offset) % apiKeys.length;
      const apiKey = apiKeys[keyIndex];
      if (!apiKey) continue;

      let response: Response;
      try {
        response = await fetch(endpoint, {
          method: "POST",
          headers: {
            authorization: "Bearer " + apiKey,
            "content-type": "application/json",
            accept: "application/json"
          },
          body: JSON.stringify({ model: env.AI_MODEL, messages, temperature: 0.2, max_tokens: 280 }),
          signal: AbortSignal.timeout(30_000)
        });
      } catch {
        throw new AppError(503, "AI_PROVIDER_UNAVAILABLE", "The AI provider is temporarily unavailable.");
      }

      if (response.status === 429) {
        rateLimitedKeySeen = true;
        continue;
      }
      if (response.status === 401 || response.status === 403) {
        rejectedKeySeen = true;
        continue;
      }
      if (!response.ok) {
        throw new AppError(502, "AI_PROVIDER_ERROR", "The AI provider could not complete the request.");
      }

      const responseText = await response.text();
      if (responseText.length > 250_000) {
        throw new AppError(502, "AI_RESPONSE_TOO_LARGE", "The AI provider returned an oversized response.");
      }

      let payload: unknown;
      try {
        payload = JSON.parse(responseText) as unknown;
      } catch {
        throw new AppError(502, "AI_RESPONSE_INVALID", "The AI provider returned invalid data.");
      }
      if (!payload || typeof payload !== "object") {
        throw new AppError(502, "AI_RESPONSE_INVALID", "The AI provider returned invalid data.");
      }

      const choices = (payload as { choices?: unknown }).choices;
      if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== "object") {
        throw new AppError(502, "AI_RESPONSE_INVALID", "The AI provider returned no answer.");
      }
      const message = (choices[0] as { message?: { content?: unknown } }).message;
      if (typeof message?.content !== "string" || !message.content.trim()) {
        throw new AppError(502, "AI_RESPONSE_INVALID", "The AI provider returned an empty answer.");
      }

      nextApiKeyIndex = (keyIndex + 1) % apiKeys.length;
      return message.content.trim().slice(0, 5000);
    }

    if (rateLimitedKeySeen) {
      throw new AppError(503, "AI_PROVIDER_LIMIT", "All available AI API keys are rate-limited or out of quota.");
    }
    if (rejectedKeySeen) {
      throw new AppError(503, "AI_PROVIDER_AUTH_FAILED", "All configured AI API keys were rejected. Check the keys in the backend environment.");
    }
    throw new AppError(503, "AI_PROVIDER_UNAVAILABLE", "The AI provider is temporarily unavailable.");
  }
}
