import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";

const getSettingsMock = vi.fn(async () => ({
  id: "settings-1",
  userId: "user-1",
  preferredLocation: "India",
  temperatureUnit: "CELSIUS",
  voiceEnabled: true,
  timezone: "Asia/Kolkata",
  speechLanguage: "hi",
  speechVoiceId: "P1bg08DkjqiVEzOn76yG"
}));

const synthesizeSpeechStreamMock = vi.fn(async () => {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array([73, 68, 51, 1]));
      controller.close();
    }
  });
});

vi.mock("../../src/services/settings/settings.service.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/services/settings/settings.service.js")>();
  return {
    ...actual,
    getSettings: getSettingsMock
  };
});

vi.mock("../../src/services/ai/speech.service.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/services/ai/speech.service.js")>();
  return {
    ...actual,
    synthesizeSpeechStream: synthesizeSpeechStreamMock
  };
});

const { speak } = await import("../../src/controllers/assistant.controller.js");

function createMockRes(): Response {
  const headers = new Map<string, string>();
  const res = {
    destroyed: false,
    statusCode: 200,
    headersSent: false,
    status: vi.fn().mockImplementation((code: number) => { res.statusCode = code; return res; }),
    set: vi.fn().mockImplementation((k: string, v: string) => { headers.set(k, v); return res; }),
    flushHeaders: vi.fn(),
    on: vi.fn(),
    once: vi.fn(),
    emit: vi.fn(),
    write: vi.fn().mockReturnValue(true),
    end: vi.fn(),
    destroy: vi.fn()
  };
  return res as unknown as Response;
}

describe("assistant.controller speak", () => {
  it("uses the user's saved voiceId and language when not overridden", async () => {
    synthesizeSpeechStreamMock.mockClear();
    const req = {
      auth: { userId: "user-1" },
      requestId: "req-1",
      body: { text: "नमस्ते सर" }
    } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn();

    await speak(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(synthesizeSpeechStreamMock).toHaveBeenCalledWith("नमस्ते सर", "P1bg08DkjqiVEzOn76yG", "hi");
  });

  it("uses an explicit valid voiceId when testing voice from Settings", async () => {
    synthesizeSpeechStreamMock.mockClear();
    const req = {
      auth: { userId: "user-1" },
      requestId: "req-2",
      body: { text: "Hello sir", voiceId: "6WwXjDDEMyNmFG95zycZ", language: "en" }
    } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn();

    await speak(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(synthesizeSpeechStreamMock).toHaveBeenCalledWith("Hello sir", "6WwXjDDEMyNmFG95zycZ", "en");
  });
});
