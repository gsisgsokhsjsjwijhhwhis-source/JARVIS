import { AppError } from "../../utils/app-error.js";
import { logger } from "../../config/logger.js";

export interface ElevenLabsSpeechOptions {
  apiKeys: readonly string[];
  voiceId: string;
  languageCode?: "en" | "hi" | "kn";
  modelId: string;
  stability: number;
  similarityBoost: number;
  speed: number;
  style?: number;
  useSpeakerBoost?: boolean;
}

const MAX_AUDIO_BYTES = 20_000_000;
const VOICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const ENGLISH_ONLY_MODELS = new Set([
  "eleven_monolingual_v1",
  "eleven_turbo_v2",
  "eleven_flash_v2",
  "eleven_english_sts_v2"
]);
const KANNADA_SUPPORTED_MODELS = new Set([
  "eleven_v3",
  "eleven_v4"
]);
const LANGUAGE_CODE_BODY_MODELS = new Set([
  "eleven_flash_v2_5",
  "eleven_turbo_v2_5",
  "eleven_v3",
  "eleven_v4"
]);
let nextApiKeyIndex = 0;

export function selectCompatibleModelForLanguage(
  configuredModelId: string,
  languageCode: "en" | "hi" | "kn" = "en"
): string {
  const model = configuredModelId.trim() || "eleven_flash_v2_5";
  if (languageCode === "kn") {
    return KANNADA_SUPPORTED_MODELS.has(model) ? model : "eleven_v3";
  }
  if (languageCode === "hi" && ENGLISH_ONLY_MODELS.has(model)) {
    return "eleven_flash_v2_5";
  }
  return model;
}

function normalizeV3Stability(stability: number): 0 | 0.5 | 1 {
  if (stability <= 0.25) return 0;
  if (stability <= 0.75) return 0.5;
  return 1;
}

function validateElevenLabsOptions(options: ElevenLabsSpeechOptions): void {
  if (!VOICE_ID_PATTERN.test(options.voiceId)) {
    throw new AppError(400, "ELEVENLABS_VOICE_INVALID", "The selected ElevenLabs voice ID is invalid.");
  }
  if (!options.modelId.trim()) {
    throw new AppError(503, "ELEVENLABS_MODEL_INVALID", "ELEVENLABS_MODEL_ID is not configured.");
  }
  if (options.languageCode === "hi" && ENGLISH_ONLY_MODELS.has(options.modelId)) {
    throw new AppError(
      400,
      "ELEVENLABS_MODEL_INCOMPATIBLE",
      "The configured ElevenLabs model (" + options.modelId + ") does not support Hindi speech. Use eleven_flash_v2_5, eleven_turbo_v2_5, eleven_multilingual_v2, or eleven_v3."
    );
  }
  if (options.languageCode === "kn" && !KANNADA_SUPPORTED_MODELS.has(options.modelId)) {
    throw new AppError(
      400,
      "ELEVENLABS_MODEL_INCOMPATIBLE",
      "The configured ElevenLabs model (" + options.modelId + ") does not support Kannada speech. Use eleven_v3 or eleven_v4."
    );
  }
  if (!Number.isFinite(options.stability) || options.stability < 0 || options.stability > 1) {
    throw new AppError(400, "ELEVENLABS_SETTINGS_INVALID", "ELEVENLABS_STABILITY must be between 0 and 1.");
  }
  if (!Number.isFinite(options.similarityBoost) || options.similarityBoost < 0 || options.similarityBoost > 1) {
    throw new AppError(400, "ELEVENLABS_SETTINGS_INVALID", "ELEVENLABS_SIMILARITY_BOOST must be between 0 and 1.");
  }
  if (!Number.isFinite(options.speed) || options.speed < 0.7 || options.speed > 1.2) {
    throw new AppError(400, "ELEVENLABS_SETTINGS_INVALID", "ELEVENLABS_SPEED must be between 0.7 and 1.2.");
  }
  const style = options.style ?? 0;
  if (!Number.isFinite(style) || style < 0 || style > 1) {
    throw new AppError(400, "ELEVENLABS_SETTINGS_INVALID", "ELEVENLABS_STYLE must be between 0 and 1.");
  }
}

export class ElevenLabsSpeechProvider {
  constructor(private readonly options: ElevenLabsSpeechOptions) {}

  async synthesize(text: string): Promise<Buffer> {
    const stream = await this.synthesizeStream(text);
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    for await (const chunk of stream) {
      const buffer = Buffer.from(chunk);
      totalBytes += buffer.length;
      if (totalBytes > MAX_AUDIO_BYTES) {
        throw new AppError(502, "AI_TTS_AUDIO_TOO_LARGE", "ElevenLabs returned an oversized audio response.");
      }
      chunks.push(buffer);
    }
    if (!totalBytes) throw new AppError(502, "AI_TTS_AUDIO_INVALID", "ElevenLabs returned an empty audio response.");
    return Buffer.concat(chunks, totalBytes);
  }

  async synthesizeStream(text: string): Promise<ReadableStream<Uint8Array>> {
    validateElevenLabsOptions(this.options);
    const { apiKeys, voiceId, modelId } = this.options;
    if (!apiKeys.length) {
      throw new AppError(
        503,
        "ELEVENLABS_NOT_CONFIGURED",
        "JARVIS's selected ElevenLabs voice is not configured. Add ELEVENLABS_API_KEYS in the Render backend environment."
      );
    }

    const url = new URL("https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(voiceId) + "/stream");
    url.searchParams.set("output_format", "mp3_44100_128");
    const voiceSettings: Record<string, unknown> = {
      stability: modelId === "eleven_v3"
        ? normalizeV3Stability(this.options.stability)
        : this.options.stability,
      similarity_boost: this.options.similarityBoost
    };

    // Eleven v3 supports style but not speed or speaker boost.
    if (modelId === "eleven_v3") {
      voiceSettings.style = this.options.style ?? 0;
    } else if (modelId !== "eleven_v4") {
      // v2 and v2.5 support the full set of voice controls.
      voiceSettings.style = this.options.style ?? 0;
      voiceSettings.use_speaker_boost = this.options.useSpeakerBoost ?? true;
      voiceSettings.speed = this.options.speed;
    }
    // Eleven v4 accepts only stability and similarity_boost.

    const requestPayload: Record<string, unknown> = {
      text,
      model_id: modelId,
      voice_settings: voiceSettings,
      apply_text_normalization: "auto"
    };
    if (this.options.languageCode && LANGUAGE_CODE_BODY_MODELS.has(modelId)) {
      requestPayload.language_code = this.options.languageCode;
    }

    const startIndex = nextApiKeyIndex % apiKeys.length;
    nextApiKeyIndex = (startIndex + 1) % apiKeys.length;
    let rejectedKeys = 0;
    let rateLimitedKeys = 0;
    let quotaLimitedKeys = 0;
    let unavailableKeys = 0;
    let upstreamFailures = 0;

    for (let offset = 0; offset < apiKeys.length; offset += 1) {
      const keyIndex = (startIndex + offset) % apiKeys.length;
      const apiKey = apiKeys[keyIndex];
      if (!apiKey) continue;

      let response: Response;
      try {
        response = await fetch(url, {
          method: "POST",
          headers: {
            "xi-api-key": apiKey,
            "content-type": "application/json",
            accept: "audio/mpeg"
          },
          body: JSON.stringify(requestPayload),
          signal: AbortSignal.timeout(20_000)
        });
      } catch {
        unavailableKeys += 1;
        logger.warn("ElevenLabs streaming request could not connect; trying the next configured key", {
          attempt: offset + 1, totalKeys: apiKeys.length, host: url.host
        });
        continue;
      }

      if (!response.ok) {
        let providerErrorCode: string | undefined;
        try {
          const payload: unknown = await response.clone().json();
          if (payload && typeof payload === "object" && "detail" in payload) {
            const detail = (payload as { detail?: unknown }).detail;
            if (detail && typeof detail === "object" && "status" in detail) {
              const status = (detail as { status?: unknown }).status;
              if (typeof status === "string") providerErrorCode = status.slice(0, 100);
            }
          }
        } catch {
          // Do not log raw provider error bodies or user text.
        }

        logger.warn("ElevenLabs streaming request was rejected", {
          upstreamStatus: response.status,
          providerErrorCode,
          attempt: offset + 1,
          totalKeys: apiKeys.length,
          providerRequestId: response.headers.get("request-id") ?? response.headers.get("xi-request-id") ?? undefined
        });

        if (providerErrorCode === "quota_exceeded" || response.status === 402) { quotaLimitedKeys += 1; continue; }
        if (response.status === 401 || response.status === 403) { rejectedKeys += 1; continue; }
        if (response.status === 429) { rateLimitedKeys += 1; continue; }
        if (response.status >= 500) { upstreamFailures += 1; continue; }
        if (response.status === 404 || providerErrorCode === "voice_not_found") {
          throw new AppError(400, "ELEVENLABS_VOICE_INVALID", "The selected ElevenLabs voice was not found. Choose a valid voice in Settings.");
        }
        if (response.status === 400 || response.status === 422) {
          throw new AppError(502, "ELEVENLABS_REQUEST_INVALID", "ElevenLabs rejected the selected voice or model. Check JARVIS Voice & Language settings.");
        }
        throw new AppError(502, "ELEVENLABS_PROVIDER_ERROR", "ElevenLabs could not generate JARVIS speech (upstream HTTP " + response.status + ").");
      }

      const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
      if (contentType && (contentType.includes("application/json") || contentType.includes("text/"))) {
        throw new AppError(502, "AI_TTS_AUDIO_INVALID", "ElevenLabs returned a non-audio response.");
      }

      const declaredLength = Number(response.headers.get("content-length"));
      if (Number.isFinite(declaredLength) && declaredLength > MAX_AUDIO_BYTES) {
        throw new AppError(502, "AI_TTS_AUDIO_TOO_LARGE", "ElevenLabs returned an oversized audio response.");
      }
      if (!response.body) throw new AppError(502, "AI_TTS_AUDIO_INVALID", "ElevenLabs returned no audio stream.");

      nextApiKeyIndex = (keyIndex + 1) % apiKeys.length;
      const reader = response.body.getReader();
      let totalBytes = 0;
      return new ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            const { done, value } = await reader.read();
            if (done) {
              if (totalBytes === 0) controller.error(new AppError(502, "AI_TTS_AUDIO_INVALID", "ElevenLabs returned an empty audio response."));
              else controller.close();
              return;
            }
            totalBytes += value.byteLength;
            if (totalBytes > MAX_AUDIO_BYTES) {
              await reader.cancel();
              controller.error(new AppError(502, "AI_TTS_AUDIO_TOO_LARGE", "ElevenLabs returned an oversized audio response."));
              return;
            }
            controller.enqueue(value);
          } catch (error) {
            controller.error(error);
          }
        },
        cancel(reason) {
          return reader.cancel(reason);
        }
      });
    }

    if (rejectedKeys === apiKeys.length) {
      throw new AppError(503, "ELEVENLABS_AUTH_FAILED", "All configured ElevenLabs API keys were rejected. Check their permissions and expiry.");
    }
    if (rateLimitedKeys + quotaLimitedKeys === apiKeys.length) {
      throw new AppError(503, "ELEVENLABS_RATE_LIMITED", "All configured ElevenLabs API keys are rate-limited or out of quota.");
    }
    if (rejectedKeys + rateLimitedKeys + quotaLimitedKeys === apiKeys.length) {
      throw new AppError(503, "ELEVENLABS_KEYS_EXHAUSTED", "All configured ElevenLabs API keys were rejected or rate-limited.");
    }
    if (unavailableKeys === apiKeys.length) {
      throw new AppError(503, "ELEVENLABS_UNAVAILABLE", "The selected JARVIS voice provider is temporarily unavailable.");
    }
    if (upstreamFailures > 0) {
      throw new AppError(502, "ELEVENLABS_PROVIDER_ERROR", "ElevenLabs could not generate speech after trying the available API keys.");
    }
    throw new AppError(503, "ELEVENLABS_UNAVAILABLE", "The selected JARVIS voice provider is temporarily unavailable.");
  }
}
