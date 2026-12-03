import { z } from "zod";
import { Readable } from "node:stream";
import { env } from "../config/env.js";
import { asyncHandler } from "../utils/async-handler.js";
import { requireUserId } from "../utils/auth-context.js";
import { assistantMessageSchema } from "../validators/assistant.schema.js";
import { processAssistantMessage } from "../services/assistant/assistant.service.js";
import { getSpeechContentType, synthesizeSpeechStream } from "../services/ai/speech.service.js";
import { getSettings, getSpeechVoiceLabel } from "../services/settings/settings.service.js";
import { speechVoiceIdSchema } from "../validators/settings.schema.js";

const assistantSpeechSchema = z.object({
  text: z.string().trim().min(1).max(3000),
  voiceId: speechVoiceIdSchema.optional(),
  language: z.enum(["en", "hi", "kn"]).optional()
});

export const chat = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const input = assistantMessageSchema.parse(req.body);
  const language = input.language ?? (await getSettings(userId)).speechLanguage;
  const data = await processAssistantMessage(userId, input.message, input.history ?? [], language);
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});

// This endpoint exposes configuration state only. It never returns credential values,
// key counts, provider URLs, or other secrets.
export const voiceStatus = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const settings = await getSettings(userId);
  const providerConfigured = env.TTS_PROVIDER === "elevenlabs"
    ? env.elevenLabsApiKeys.length > 0
    : env.AI_PROVIDER === "openai-compatible";
  const credentialsConfigured = env.TTS_PROVIDER === "elevenlabs"
    ? env.elevenLabsApiKeys.length > 0
    : env.aiApiKeys.length > 0;
  const modelConfigured = env.TTS_PROVIDER === "elevenlabs"
    ? Boolean(env.ELEVENLABS_MODEL_ID)
    : Boolean(env.AI_TTS_MODEL.trim());
  res.status(200).json({
    data: {
      configured: providerConfigured && credentialsConfigured && modelConfigured,
      provider: env.TTS_PROVIDER,
      providerConfigured,
      credentialsConfigured,
      modelConfigured,
      voice: getSpeechVoiceLabel(settings.speechVoiceId),
      voiceId: settings.speechVoiceId,
      speechLanguage: settings.speechLanguage,
      voiceGender: "male"
    },
    meta: { requestId: req.requestId }
  });
});

export const speak = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const input = assistantSpeechSchema.parse(req.body);
  const settings = await getSettings(userId);
  const targetVoiceId = input.voiceId ?? settings.speechVoiceId;
  const targetLanguage = input.language ?? settings.speechLanguage;
  const audioStream = await synthesizeSpeechStream(input.text, targetVoiceId, targetLanguage);
  res.status(200)
    .set("Content-Type", getSpeechContentType())
    .set("Cache-Control", "private, no-store")
    .set("X-Content-Type-Options", "nosniff");
  res.flushHeaders();
  const nodeStream = Readable.fromWeb(audioStream as unknown as import("node:stream/web").ReadableStream<Uint8Array>);
  nodeStream.on("error", (error) => {
    if (!res.destroyed) res.destroy(error);
  });
  nodeStream.pipe(res);
});
