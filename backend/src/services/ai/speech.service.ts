import { AppError } from "../../utils/app-error.js";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import {
  ElevenLabsSpeechProvider,
  selectCompatibleModelForLanguage
} from "../../providers/ai/elevenlabs-speech.provider.js";

let nextSpeechKeyIndex = 0;

function splitOversizedSentence(sentence: string, limit: number): string[] {
  const pieces: string[] = [];
  let remaining = sentence.trim();

  while (remaining.length > limit) {
    const window = remaining.slice(0, limit + 1);
    const punctuationBoundary = [";", ":", ","]
      .map((mark) => ({ index: window.lastIndexOf(mark), width: 1 }))
      .filter((item) => item.index > Math.floor(limit * 0.4))
      .sort((a, b) => b.index - a.index)[0];
    const wordBoundary = { index: window.lastIndexOf(" "), width: 0 };
    const boundary = punctuationBoundary ?? (wordBoundary.index > Math.floor(limit * 0.4) ? wordBoundary : undefined);
    const cutAt = boundary ? boundary.index + boundary.width : limit;
    const chunk = remaining.slice(0, cutAt).trim();
    if (!chunk) {
      pieces.push(remaining.slice(0, limit));
      remaining = remaining.slice(limit).trimStart();
    } else {
      pieces.push(chunk);
      remaining = remaining.slice(cutAt).trimStart();
    }
  }

  if (remaining) pieces.push(remaining);
  return pieces;
}

export function splitSpeechText(text: string, limit = 200): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  if (!Number.isInteger(limit) || limit < 1) throw new Error("Speech chunk limit must be a positive integer.");

  // Keep full sentences together wherever possible. Orpheus voices sentence
  // prosody far more naturally than when text is split at an arbitrary word.
  const sentences = normalized.match(/[^.!?]+[.!?]+(?:["'”’)}\]]*)|[^.!?]+$/g) ?? [normalized];
  const chunks: string[] = [];
  let current = "";

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (sentence.length > limit) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      chunks.push(...splitOversizedSentence(sentence, limit));
      continue;
    }

    const candidate = current ? current + " " + sentence : sentence;
    if (candidate.length <= limit) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = sentence;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

interface WavParts {
  formatChunk: Buffer;
  audioData: Buffer;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
  blockAlign: number;
}

function parseWav(buffer: Buffer): WavParts {
  if (buffer.length < 44 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") {
    throw new AppError(502, "AI_TTS_AUDIO_INVALID", "The voice provider returned an invalid WAV file.");
  }

  let offset = 12;
  let formatChunk: Buffer | null = null;
  let audioData: Buffer | null = null;
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkSize;
    if (dataEnd > buffer.length) {
      throw new AppError(502, "AI_TTS_AUDIO_INVALID", "The voice provider returned a truncated WAV file.");
    }
    const paddedEnd = dataEnd + (chunkSize % 2);
    if (paddedEnd > buffer.length && chunkSize % 2 !== 0) {
      throw new AppError(502, "AI_TTS_AUDIO_INVALID", "The voice provider returned a malformed WAV file.");
    }
    if (chunkId === "fmt ") {
      if (chunkSize < 16 || buffer.readUInt16LE(dataStart) !== 1) {
        throw new AppError(502, "AI_TTS_AUDIO_INVALID", "The voice provider returned an unsupported WAV encoding.");
      }
      formatChunk = Buffer.from(buffer.subarray(offset, paddedEnd));
    }
    if (chunkId === "data") audioData = Buffer.from(buffer.subarray(dataStart, dataEnd));
    offset = paddedEnd;
  }
  if (!formatChunk || !audioData) {
    throw new AppError(502, "AI_TTS_AUDIO_INVALID", "The voice provider returned an incomplete WAV file.");
  }

  const channels = formatChunk.readUInt16LE(10);
  const sampleRate = formatChunk.readUInt32LE(12);
  const blockAlign = formatChunk.readUInt16LE(20);
  const bitsPerSample = formatChunk.readUInt16LE(22);
  if (!channels || !sampleRate || !blockAlign || audioData.length % blockAlign !== 0) {
    throw new AppError(502, "AI_TTS_AUDIO_INVALID", "The voice provider returned invalid PCM audio metadata.");
  }

  return { formatChunk, audioData, channels, sampleRate, bitsPerSample, blockAlign };
}

function trimEdgeSilence(parts: WavParts): Buffer {
  // Orpheus returns PCM WAV. Trim at most 90 ms of near-silence at each edge;
  // keep a short 12 ms pad to avoid cutting the onset or tail of a phoneme.
  if (parts.bitsPerSample !== 16) return parts.audioData;
  const frames = Math.floor(parts.audioData.length / parts.blockAlign);
  const maxTrimFrames = Math.floor(parts.sampleRate * 0.09);
  const paddingFrames = Math.floor(parts.sampleRate * 0.012);
  const quiet = (frame: number): boolean => {
    const base = frame * parts.blockAlign;
    for (let channel = 0; channel < parts.channels; channel += 1) {
      const sample = parts.audioData.readInt16LE(base + channel * 2);
      if (Math.abs(sample) > 110) return false;
    }
    return true;
  };

  let firstSound = 0;
  while (firstSound < Math.min(maxTrimFrames, frames) && quiet(firstSound)) firstSound += 1;
  let lastSound = frames - 1;
  while (lastSound >= Math.max(0, frames - maxTrimFrames) && quiet(lastSound)) lastSound -= 1;

  const startFrame = Math.max(0, firstSound - paddingFrames);
  const endFrame = Math.min(frames, lastSound + 1 + paddingFrames);
  if (endFrame <= startFrame || startFrame === 0 && endFrame === frames) return parts.audioData;
  return parts.audioData.subarray(startFrame * parts.blockAlign, endFrame * parts.blockAlign);
}

function createPcmSilence(parts: WavParts, durationMs: number): Buffer {
  const frames = Math.max(0, Math.round(parts.sampleRate * durationMs / 1000));
  const silence = Buffer.alloc(frames * parts.blockAlign);
  // 8-bit PCM is unsigned and its digital midpoint is 128, not 0.
  if (parts.bitsPerSample === 8) silence.fill(128);
  return silence;
}

function joinPauseAfter(text: string): number {
  const trimmed = text.trimEnd();
  if (/[.!?]["'”’)}\]]*$/.test(trimmed)) return 125;
  if (/[,;:]["'”’)}\]]*$/.test(trimmed)) return 70;
  return 35;
}

export function combineWavFiles(files: Buffer[], spokenChunks: string[] = []): Buffer {
  if (files.length === 0) {
    throw new AppError(502, "AI_TTS_AUDIO_INVALID", "The voice provider returned no audio segments.");
  }
  const parsed = files.map(parseWav);
  const first = parsed[0];
  if (!first || parsed.some((item) => !item.formatChunk.equals(first.formatChunk))) {
    throw new AppError(502, "AI_TTS_AUDIO_INVALID", "The voice provider returned incompatible audio segments.");
  }

  const audioParts: Buffer[] = [];
  for (let index = 0; index < parsed.length; index += 1) {
    const item = parsed[index];
    if (!item) continue;
    audioParts.push(trimEdgeSilence(item));
    if (index < parsed.length - 1 && spokenChunks.length === files.length) {
      audioParts.push(createPcmSilence(first, joinPauseAfter(spokenChunks[index] ?? "")));
    }
  }

  const audioData = Buffer.concat(audioParts);
  const dataHeader = Buffer.alloc(8);
  dataHeader.write("data", 0, "ascii");
  dataHeader.writeUInt32LE(audioData.length, 4);
  const padding = audioData.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0);
  const riffHeader = Buffer.alloc(12);
  riffHeader.write("RIFF", 0, "ascii");
  riffHeader.writeUInt32LE(4 + first.formatChunk.length + dataHeader.length + audioData.length + padding.length, 4);
  riffHeader.write("WAVE", 8, "ascii");
  return Buffer.concat([riffHeader, first.formatChunk, dataHeader, audioData, padding]);
}

async function synthesizeChunk(text: string): Promise<Buffer> {
  const apiKeys = env.aiApiKeys;
  if (env.AI_PROVIDER !== "openai-compatible" || apiKeys.length === 0) {
    throw new AppError(503, "AI_NOT_CONFIGURED", "Configure Groq AI_API_KEYS to enable JARVIS voice replies.");
  }

  const baseUrl = env.AI_BASE_URL.replace(/\/+$/, "");
  const endpoint = baseUrl + "/audio/speech";
  const startIndex = nextSpeechKeyIndex % apiKeys.length;
  nextSpeechKeyIndex = (startIndex + 1) % apiKeys.length;
  let rateLimited = false;
  let rejected = false;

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
          accept: "audio/wav"
        },
        body: JSON.stringify({
          model: env.AI_TTS_MODEL,
          input: text,
          voice: env.AI_TTS_VOICE,
          response_format: "wav"
        }),
        signal: AbortSignal.timeout(30_000)
      });
    } catch {
      throw new AppError(503, "AI_TTS_UNAVAILABLE", "JARVIS voice generation is temporarily unavailable.");
    }

    if (response.status === 429) {
      rateLimited = true;
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      rejected = true;
      continue;
    }
    if (!response.ok) {
      let providerErrorCode: string | undefined;
      let providerErrorType: string | undefined;
      try {
        const body: unknown = await response.clone().json();
        if (body && typeof body === "object" && "error" in body) {
          const providerError = (body as { error?: unknown }).error;
          if (providerError && typeof providerError === "object") {
            const record = providerError as Record<string, unknown>;
            providerErrorCode = typeof record.code === "string" ? record.code.slice(0, 100) : undefined;
            providerErrorType = typeof record.type === "string" ? record.type.slice(0, 100) : undefined;
          }
        }
      } catch {
        // Provider error bodies may not be JSON. Never log their raw contents.
      }
      logger.warn("Groq speech request was rejected", {
        upstreamStatus: response.status,
        providerErrorCode,
        providerErrorType,
        providerRequestId: response.headers.get("x-request-id") ?? response.headers.get("x-groq-request-id") ?? undefined
      });
      if (providerErrorCode === "model_terms_required") {
        throw new AppError(
          503,
          "AI_TTS_TERMS_REQUIRED",
          "Accept Groq's Orpheus English model terms once in the Groq Console to enable JARVIS's natural male voice."
        );
      }
      throw new AppError(502, "AI_TTS_PROVIDER_ERROR", "Groq could not generate the JARVIS voice (upstream HTTP " + response.status + ").");
    }

    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > 4_000_000) {
      throw new AppError(502, "AI_TTS_AUDIO_TOO_LARGE", "The voice provider returned an oversized audio segment.");
    }
    const audio = Buffer.from(await response.arrayBuffer());
    if (audio.length > 4_000_000) {
      throw new AppError(502, "AI_TTS_AUDIO_TOO_LARGE", "The voice provider returned an oversized audio segment.");
    }
    parseWav(audio);
    nextSpeechKeyIndex = (keyIndex + 1) % apiKeys.length;
    return audio;
  }

  if (rateLimited) throw new AppError(503, "AI_PROVIDER_LIMIT", "All available Groq API keys are rate-limited for voice generation.");
  if (rejected) throw new AppError(503, "AI_PROVIDER_AUTH_FAILED", "All configured Groq API keys were rejected.");
  throw new AppError(503, "AI_TTS_UNAVAILABLE", "JARVIS voice generation is temporarily unavailable.");
}

export function getSpeechContentType(): "audio/mpeg" | "audio/wav" {
  return env.TTS_PROVIDER === "elevenlabs" ? "audio/mpeg" : "audio/wav";
}

export async function synthesizeSpeech(
  text: string,
  voiceId = env.ELEVENLABS_VOICE_ID,
  languageCode: "en" | "hi" | "kn" = "en"
): Promise<Buffer> {
  const normalized = text.trim();
  if (!normalized || normalized.length > 3000) {
    throw new AppError(400, "AI_TTS_TEXT_INVALID", "Voice output must contain between 1 and 3,000 characters.");
  }

  if (env.TTS_PROVIDER === "elevenlabs") {
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: env.elevenLabsApiKeys,
      voiceId,
      languageCode,
      modelId: selectCompatibleModelForLanguage(env.ELEVENLABS_MODEL_ID, languageCode),
      stability: env.ELEVENLABS_STABILITY,
      similarityBoost: env.ELEVENLABS_SIMILARITY_BOOST,
      style: env.ELEVENLABS_STYLE,
      useSpeakerBoost: env.ELEVENLABS_USE_SPEAKER_BOOST,
      speed: env.ELEVENLABS_SPEED
    });
    return provider.synthesize(normalized);
  }

  const chunks = splitSpeechText(normalized, 200);
  if (chunks.length > 15) {
    throw new AppError(400, "AI_TTS_TEXT_TOO_LONG", "The requested spoken response is too long.");
  }

  const audioFiles: Buffer[] = new Array(chunks.length);
  let nextChunk = 0;
  let firstError: unknown;
  let failed = false;
  const workerCount = Math.min(3, chunks.length);
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (!failed) {
      const index = nextChunk++;
      if (index >= chunks.length) return;
      const chunk = chunks[index];
      if (!chunk) continue;
      try {
        audioFiles[index] = await synthesizeChunk(chunk);
      } catch (error) {
        if (!failed) firstError = error;
        failed = true;
        return;
      }
    }
  }));

  if (failed) throw firstError;

  const totalBytes = audioFiles.reduce((total, audio) => total + audio.length, 0);
  if (totalBytes > 20_000_000) {
    throw new AppError(502, "AI_TTS_AUDIO_TOO_LARGE", "The generated voice response was too large.");
  }

  return combineWavFiles(audioFiles, chunks);
}


export async function synthesizeSpeechStream(
  text: string,
  voiceId = env.ELEVENLABS_VOICE_ID,
  languageCode: "en" | "hi" | "kn" = "en"
): Promise<ReadableStream<Uint8Array>> {
  const normalized = text.trim();
  if (!normalized || normalized.length > 3000) {
    throw new AppError(400, "AI_TTS_TEXT_INVALID", "Voice output must contain between 1 and 3,000 characters.");
  }
  if (env.TTS_PROVIDER !== "elevenlabs") {
    throw new AppError(503, "ELEVENLABS_REQUIRED", "JARVIS voice playback is set to ElevenLabs. Set TTS_PROVIDER to elevenlabs.");
  }
  const provider = new ElevenLabsSpeechProvider({
    apiKeys: env.elevenLabsApiKeys,
    voiceId,
    languageCode,
    modelId: selectCompatibleModelForLanguage(env.ELEVENLABS_MODEL_ID, languageCode),
    stability: env.ELEVENLABS_STABILITY,
    similarityBoost: env.ELEVENLABS_SIMILARITY_BOOST,
    style: env.ELEVENLABS_STYLE,
    useSpeakerBoost: env.ELEVENLABS_USE_SPEAKER_BOOST,
    speed: env.ELEVENLABS_SPEED
  });
  return provider.synthesizeStream(normalized);
}
