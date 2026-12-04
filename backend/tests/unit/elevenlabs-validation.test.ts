import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ElevenLabsSpeechProvider,
  selectCompatibleModelForLanguage
} from "../../src/providers/ai/elevenlabs-speech.provider.js";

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
  it("routes languages to compatible models and sends only supported model settings", async () => {
    expect(selectCompatibleModelForLanguage("eleven_flash_v2_5", "en")).toBe("eleven_flash_v2_5");
    expect(selectCompatibleModelForLanguage("eleven_flash_v2_5", "hi")).toBe("eleven_flash_v2_5");
    expect(selectCompatibleModelForLanguage("eleven_flash_v2_5", "kn")).toBe("eleven_v3");
    expect(selectCompatibleModelForLanguage("eleven_monolingual_v1", "hi")).toBe("eleven_flash_v2_5");
    expect(selectCompatibleModelForLanguage("eleven_v4", "kn")).toBe("eleven_v4");

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(Buffer.from("ID3audio"), { status: 200, headers: { "content-type": "audio/mpeg" } })
    );
    vi.stubGlobal("fetch", fetchMock);

    const v3Provider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-key"], voiceId: "6WwXjDDEMyNmFG95zycZ", languageCode: "kn",
      modelId: "eleven_v3", stability: 0.55, similarityBoost: 0.8, speed: 1.0,
      style: 0.2, useSpeakerBoost: true
    });
    await v3Provider.synthesize("ನಮಸ್ಕಾರ");
    const v3Body = JSON.parse(String((fetchMock.mock.calls[0] as [URL, RequestInit])[1].body)) as {
      model_id: string; language_code?: string; voice_settings: Record<string, unknown>;
    };
    expect(v3Body.model_id).toBe("eleven_v3");
    expect(v3Body.language_code).toBe("kn");
    expect(v3Body.voice_settings).toEqual({ stability: 0.5, similarity_boost: 0.8, style: 0.2 });
    expect("speed" in v3Body.voice_settings).toBe(false);
    expect("use_speaker_boost" in v3Body.voice_settings).toBe(false);

    const v4Provider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-key"], voiceId: "6WwXjDDEMyNmFG95zycZ", languageCode: "kn",
      modelId: "eleven_v4", stability: 0.55, similarityBoost: 0.8, speed: 1.0,
      style: 0.2, useSpeakerBoost: true
    });
    await v4Provider.synthesize("ನಮಸ್ಕಾರ");
    const v4Body = JSON.parse(String((fetchMock.mock.calls[1] as [URL, RequestInit])[1].body)) as {
      model_id: string; language_code?: string; voice_settings: Record<string, unknown>;
    };
    expect(v4Body.model_id).toBe("eleven_v4");
    expect(v4Body.language_code).toBe("kn");
    expect(v4Body.voice_settings).toEqual({ stability: 0.55, similarity_boost: 0.8 });

    const multilingualProvider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-key"], voiceId: "6WwXjDDEMyNmFG95zycZ", languageCode: "hi",
      modelId: "eleven_multilingual_v2", stability: 0.55, similarityBoost: 0.8, speed: 1.0
    });
    await multilingualProvider.synthesize("नमस्ते");
    const multilingualBody = JSON.parse(String((fetchMock.mock.calls[2] as [URL, RequestInit])[1].body)) as {
      model_id: string; language_code?: string; voice_settings: Record<string, unknown>;
    };
    expect("language_code" in multilingualBody).toBe(false);
    expect(multilingualBody.voice_settings.speed).toBe(1.0);
  });

});
