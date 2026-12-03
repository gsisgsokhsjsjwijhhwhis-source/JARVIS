import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyBargeIn, selectMaleVoice, speakText, stopSpeaking } from "../src/lib/speech";
import * as apiClient from "../src/lib/api-client";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  stopSpeaking();
});

function voice(name: string, lang = "en-US"): SpeechSynthesisVoice {
  return { name, lang } as SpeechSynthesisVoice;
}

describe("JARVIS device voice selection", () => {
  it("prefers an explicitly male English voice over female voices", () => {
    const female = voice("Microsoft Zira Desktop");
    const male = voice("Microsoft David Desktop");
    expect(selectMaleVoice([female, male])).toBe(male);
  });

  it("does not choose a clearly female English voice when no male label is present", () => {
    const female = voice("Google UK English Female");
    const other = voice("English Voice");
    expect(selectMaleVoice([female, other])).toBe(other);
  });

  it("does not select a non-English male voice over an English voice", () => {
    const hindiMale = voice("Microsoft Ravi", "hi-IN");
    const english = voice("English Voice", "en-IN");
    expect(selectMaleVoice([hindiMale, english])).toBe(english);
  });

  it("selects a Hindi device voice when Hindi is selected", () => {
    const hindi = voice("Microsoft Ravi", "hi-IN");
    const english = voice("Microsoft David", "en-IN");
    expect(selectMaleVoice([english, hindi], "hi")).toBe(hindi);
  });

  it("returns null when the device has no English voice", () => {
    expect(selectMaleVoice([voice("Microsoft David", "fr-FR")])).toBeNull();
  });
});

describe("JARVIS Live Mode interruption classification", () => {
  it("recognizes stop Jarvis as an immediate playback stop command", () => {
    expect(classifyBargeIn("Stop Jarvis!", "Here is today's weather."))
      .toEqual({ kind: "stop" });
  });

  it("recognizes a new question addressed to JARVIS during playback", () => {
    expect(classifyBargeIn("Hey Jarvis, what's the weather in Bangalore?", "The market opened higher today."))
      .toEqual({ kind: "question", text: "what s the weather in bangalore" });
  });

  it("recognizes the wake phrase hi Jarvis as an immediate greeting", () => {
    expect(classifyBargeIn("Hi Jarvis", "The weather is clear today."))
      .toEqual({ kind: "question", text: "hi" });
  });

  it("interrupts spoken audio for an ordinary new sentence without requiring the wake word", () => {
    expect(classifyBargeIn("What is the weather today", "I will now check the markets."))
      .toEqual({ kind: "question", text: "what is the weather today" });
  });

  it("recognizes an immediate stop phrase when Jarvis is speaking", () => {
    expect(classifyBargeIn("Jarvis stop", "I am checking the forecast now."))
      .toEqual({ kind: "stop" });
  });

  it("ignores speech-recognition echo copied from the assistant's current response", () => {
    expect(classifyBargeIn("The market opened higher today", "The market opened higher today. The NIFTY is moving up."))
      .toEqual({ kind: "ignore" });
  });

  it("recognizes a Hindi stop command during Hindi playback", () => {
    expect(classifyBargeIn("जार्विस रुको", "मौसम साफ है।", "hi"))
      .toEqual({ kind: "stop" });
  });

  it("accepts a Hindi question during Hindi playback", () => {
    expect(classifyBargeIn("आज का मौसम कैसा है", "मैं सुन रहा हूँ।", "hi"))
      .toEqual({ kind: "question", text: "आज का मौसम कैसा है" });
  });

  it("recognizes a Kannada stop command and Kannada question without stripping combining marks", () => {
    expect(classifyBargeIn("ಜಾರ್ವಿಸ್ ನಿಲ್ಲಿಸು", "ಇಂದಿನ ಹವಾಮಾನ ಸ್ಪಷ್ಟವಾಗಿದೆ.", "kn"))
      .toEqual({ kind: "stop" });
    expect(classifyBargeIn("ಇಂದಿನ ಹವಾಮಾನ ಹೇಗಿದೆ", "ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ.", "kn"))
      .toEqual({ kind: "question", text: "ಇಂದಿನ ಹವಾಮಾನ ಹೇಗಿದೆ" });
  });

  it("ignores unrelated fragments during playback", () => {
    expect(classifyBargeIn("market opened higher", "The weather is cloudy today."))
      .toEqual({ kind: "ignore" });
  });
});

describe("JARVIS cloud audio playback", () => {
  it("requests backend speech stream and plays audio when window Audio is available", async () => {
    const audioStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([73, 68, 51, 1, 2]));
        controller.close();
      }
    });
    const streamSpy = vi.spyOn(apiClient, "apiFetchAudioStream").mockResolvedValue(audioStream);

    const listeners = new Map<string, Set<() => void>>();
    const mockAudio = {
      preload: "",
      src: "",
      play: vi.fn().mockImplementation(async () => {
        setTimeout(() => {
          listeners.get("ended")?.forEach((cb) => cb());
        }, 0);
      }),
      pause: vi.fn(),
      load: vi.fn(),
      removeAttribute: vi.fn(),
      addEventListener: vi.fn((event: string, cb: () => void) => {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event)!.add(cb);
      }),
      removeEventListener: vi.fn((event: string, cb: () => void) => {
        listeners.get(event)?.delete(cb);
      })
    };

    vi.stubGlobal("window", {});
    vi.stubGlobal("Audio", vi.fn(function () { return mockAudio; }));
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:mock-audio"),
      revokeObjectURL: vi.fn()
    });

    const onStart = vi.fn();
    await expect(speakText("Hello sir", "en", onStart, "6WwXjDDEMyNmFG95zycZ")).resolves.toBe("cloud");
    expect(streamSpy).toHaveBeenCalledWith(
      "/api/v1/assistant/speech",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ text: "Hello sir", voiceId: "6WwXjDDEMyNmFG95zycZ", language: "en" })
      }),
      45_000
    );
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(mockAudio.play).toHaveBeenCalledTimes(1);
  });

  it("propagates backend speech errors instead of falling back to browser speech", async () => {
    vi.stubGlobal("window", {});
    vi.spyOn(apiClient, "apiFetchAudioStream").mockRejectedValue(
      new apiClient.ApiError("All configured ElevenLabs API keys are rate-limited or out of quota.", 503, "ELEVENLABS_RATE_LIMITED")
    );

    await expect(speakText("Hello sir", "en")).rejects.toThrow("rate-limited or out of quota");
  });

  it("stops and aborts active speech cleanly on stopSpeaking()", async () => {
    let capturedSignal: AbortSignal | undefined;
    vi.stubGlobal("window", {});
    vi.spyOn(apiClient, "apiFetchAudioStream").mockImplementation((_path, init) => {
      capturedSignal = init?.signal as AbortSignal | undefined;
      return new Promise((_resolve, reject) => {
        capturedSignal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });

    const pending = speakText("Long response", "en");
    expect(capturedSignal?.aborted).toBe(false);
    stopSpeaking();
    expect(capturedSignal?.aborted).toBe(true);
    await expect(pending).resolves.toBe("cloud");
  });
});
