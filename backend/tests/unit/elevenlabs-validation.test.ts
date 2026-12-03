import { afterEach, describe, expect, it, vi } from "vitest";
import { ElevenLabsSpeechProvider } from "../../src/providers/ai/elevenlabs-speech.provider.js";

afterEach(() => vi.unstubAllGlobals());

describe("ElevenLabs validation and failure modes", () => {
  it("rejects English-only models when Hindi is requested", async () => {
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-key"],
      voiceId: "P1bg08DkjqiVEzOn76yG",
      languageCode: "hi",
      modelId: "eleven_monolingual_v1",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 1.0
    });

    await expect(provider.synthesize("नमस्ते")).rejects.toMatchObject({
      code: "ELEVENLABS_MODEL_INCOMPATIBLE",
      statusCode: 400
    });
  });

  it("rejects invalid voice IDs before making network calls", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-key"],
      voiceId: "bad!",
      modelId: "eleven_flash_v2_5",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 1.0
    });

    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "ELEVENLABS_VOICE_INVALID",
      statusCode: 400
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("handles voice_not_found / 404 responses clearly", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: { status: "voice_not_found" } }), { status: 404 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-key"],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_flash_v2_5",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 1.0
    });

    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "ELEVENLABS_VOICE_INVALID",
      statusCode: 400
    });
  });

  it("rotates on quota_exceeded and reports rate/quota exhaustion when all keys are exhausted", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: { status: "quota_exceeded" } }), { status: 401 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["quota-key-1", "quota-key-2"],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_flash_v2_5",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 1.0
    });

    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "ELEVENLABS_RATE_LIMITED",
      statusCode: 503
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects empty audio responses and non-audio content types", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(Buffer.alloc(0), { status: 200, headers: { "content-type": "audio/mpeg" } }))
    );
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-key"],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_flash_v2_5",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 1.0
    });

    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "AI_TTS_AUDIO_INVALID",
      statusCode: 502
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{\"error\":true}", { status: 200, headers: { "content-type": "application/json" } }))
    );
    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "AI_TTS_AUDIO_INVALID",
      statusCode: 502
    });
  });

  it("handles network failures across all keys", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNRESET")));
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["key-1", "key-2"],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_flash_v2_5",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 1.0
    });

    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "ELEVENLABS_UNAVAILABLE",
      statusCode: 503
    });
  });
});
