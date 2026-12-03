import { afterEach, describe, expect, it, vi } from "vitest";
import { ElevenLabsSpeechProvider } from "../../src/providers/ai/elevenlabs-speech.provider.js";

afterEach(() => vi.unstubAllGlobals());

describe("ElevenLabs JARVIS speech provider", () => {
  it("sends the selected voice, model and balanced voice settings server-side", async () => {
    const audio = Buffer.from("ID3smooth-j a r v i s");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(audio, { status: 200, headers: { "content-type": "audio/mpeg" } })
    );
    vi.stubGlobal("fetch", fetchMock);

    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-secret-not-logged"],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_multilingual_v2",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 0.98
    });
    const result = await provider.synthesize("Hello, sir. How can I help you?");

    expect(result).toEqual(audio);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [rawUrl, request] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(String(rawUrl)).toContain("/v1/text-to-speech/6WwXjDDEMyNmFG95zycZ/stream");
    expect(request.headers).toMatchObject({ "xi-api-key": "test-secret-not-logged" });
    const body = JSON.parse(String(request.body)) as Record<string, unknown>;
    expect(body.model_id).toBe("eleven_multilingual_v2");
    expect(body.text).toBe("Hello, sir. How can I help you?");
    expect(body.voice_settings).toMatchObject({ stability: 0.55, similarity_boost: 0.8, speed: 0.98, style: 0, use_speaker_boost: true });
  });

  it("streams audio chunks and sends the configured language to ElevenLabs", async () => {
    const chunks = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([73, 68, 51, 1]));
        controller.enqueue(new Uint8Array([2, 3, 4]));
        controller.close();
      }
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(chunks, { status: 200, headers: { "content-type": "audio/mpeg" } })
    );
    vi.stubGlobal("fetch", fetchMock);
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-key"],
      voiceId: "P1bg08DkjqiVEzOn76yG",
      languageCode: "hi",
      modelId: "eleven_flash_v2_5",
      stability: 0.5,
      similarityBoost: 0.8,
      speed: 1.08
    });
    const stream = await provider.synthesizeStream("नमस्ते सर।");
    const collected: number[] = [];
    for await (const chunk of stream) collected.push(...chunk);
    expect(collected).toEqual([73, 68, 51, 1, 2, 3, 4]);
    const [rawUrl, request] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(String(rawUrl)).toContain("/v1/text-to-speech/P1bg08DkjqiVEzOn76yG/stream");
    const body = JSON.parse(String(request.body)) as { model_id: string; language_code?: string };
    expect(body.model_id).toBe("eleven_flash_v2_5");
    expect(body.language_code).toBe("hi");
  });

  it("fails clearly without exposing or requiring an API key in chat", async () => {
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: [],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_multilingual_v2",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 0.98
    });
    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "ELEVENLABS_NOT_CONFIGURED",
      statusCode: 503
    });
  });

  it("returns a safe rate-limit error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("Too many requests", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["test-key"],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_multilingual_v2",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 0.98
    });
    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "ELEVENLABS_RATE_LIMITED",
      statusCode: 503
    });
  });

  it("fails over from a rejected key to the next working key", async () => {
    const audio = Buffer.from("ID3voice-from-second-key");
    const attemptedKeys: string[] = [];
    const fetchMock = vi.fn().mockImplementation((_url: URL, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      const key = headers["xi-api-key"] ?? "";
      attemptedKeys.push(key);
      if (key === "key-one-invalid") {
        return Promise.resolve(new Response(JSON.stringify({ detail: { status: "invalid_api_key" } }), { status: 401 }));
      }
      return Promise.resolve(new Response(audio, { status: 200, headers: { "content-type": "audio/mpeg" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["key-one-invalid", "key-two-working", "key-three-unused"],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_multilingual_v2",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 0.98
    });

    await expect(provider.synthesize("Hello, sir.")).resolves.toEqual(audio);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(attemptedKeys).toContain("key-one-invalid");
    expect(attemptedKeys).toContain("key-two-working");
    expect(attemptedKeys).not.toContain("key-three-unused");
  });

  it("rotates to the next key on the next successful request", async () => {
    const attemptedKeys: string[] = [];
    const fetchMock = vi.fn().mockImplementation((_url: URL, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      attemptedKeys.push(headers["xi-api-key"] ?? "");
      return Promise.resolve(new Response(Buffer.from("ID3audio"), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["rotation-key-a", "rotation-key-b"],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_multilingual_v2",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 0.98
    });

    await provider.synthesize("First.");
    await provider.synthesize("Second.");
    expect(attemptedKeys).toHaveLength(2);
    expect(attemptedKeys[0]).not.toBe(attemptedKeys[1]);
  });

  it("tries every key when the provider rate-limits each one", async () => {
    const attemptedKeys: string[] = [];
    const fetchMock = vi.fn().mockImplementation((_url: URL, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      attemptedKeys.push(headers["xi-api-key"] ?? "");
      return Promise.resolve(new Response("Too many requests", { status: 429 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const provider = new ElevenLabsSpeechProvider({
      apiKeys: ["quota-key-a", "quota-key-b", "quota-key-c"],
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_multilingual_v2",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 0.98
    });

    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "ELEVENLABS_RATE_LIMITED",
      statusCode: 503
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(new Set(attemptedKeys).size).toBe(3);
  });

  it("tries every key in a pool larger than five before reporting all keys rejected", async () => {
    const apiKeys = Array.from({ length: 12 }, (_, index) => "key-" + (index + 1));
    const attemptedKeys: string[] = [];
    const fetchMock = vi.fn().mockImplementation((_url: URL, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      attemptedKeys.push(headers["xi-api-key"] ?? "");
      return Promise.resolve(new Response("invalid key", { status: 401 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new ElevenLabsSpeechProvider({
      apiKeys,
      voiceId: "6WwXjDDEMyNmFG95zycZ",
      modelId: "eleven_multilingual_v2",
      stability: 0.55,
      similarityBoost: 0.8,
      speed: 0.98
    });

    await expect(provider.synthesize("Hello")).rejects.toMatchObject({
      code: "ELEVENLABS_AUTH_FAILED",
      statusCode: 503
    });
    expect(fetchMock).toHaveBeenCalledTimes(12);
    expect(new Set(attemptedKeys)).toEqual(new Set(apiKeys));
  });
});
