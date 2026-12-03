import { describe, expect, it } from "vitest";
import { combineWavFiles, splitSpeechText } from "../../src/services/ai/speech.service.js";

function createPcmWav(data: Buffer, channels = 1): Buffer {
  const format = Buffer.alloc(24);
  format.write("fmt ", 0, "ascii");
  format.writeUInt32LE(16, 4);
  format.writeUInt16LE(1, 8);
  format.writeUInt16LE(channels, 10);
  format.writeUInt32LE(16000, 12);
  format.writeUInt32LE(16000 * channels * 2, 16);
  format.writeUInt16LE(channels * 2, 20);
  format.writeUInt16LE(16, 22);

  const dataHeader = Buffer.alloc(8);
  dataHeader.write("data", 0, "ascii");
  dataHeader.writeUInt32LE(data.length, 4);
  const padding = data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0);
  const riff = Buffer.alloc(12);
  riff.write("RIFF", 0, "ascii");
  riff.writeUInt32LE(4 + format.length + dataHeader.length + data.length + padding.length, 4);
  riff.write("WAVE", 8, "ascii");
  return Buffer.concat([riff, format, dataHeader, data, padding]);
}

describe("splitSpeechText", () => {
  it("keeps every Orpheus input chunk within 200 characters", () => {
    const input = Array.from({ length: 70 }, (_, index) => "sentence" + index + ".").join(" ");
    const chunks = splitSpeechText(input);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 200)).toBe(true);
  });

  it("preserves normal words and punctuation across chunks", () => {
    const input = "Hello, sir. I'm JARVIS. How can I help you?";
    expect(splitSpeechText(input)).toEqual([input]);
  });

  it("keeps complete sentences together instead of cutting at arbitrary word boundaries", () => {
    const input = "First sentence is complete. Second sentence is complete. Third sentence is complete.";
    expect(splitSpeechText(input, 100)).toEqual([input]);
  });

  it("splits long prose at clause boundaries and preserves every word", () => {
    const input = "The opening clause is deliberately short, and the next clause should stay readable.";
    const chunks = splitSpeechText(input, 48);
    expect(chunks.every((chunk) => chunk.length <= 48)).toBe(true);
    expect(chunks.join(" ")).toBe(input);
    expect(chunks[0]).toMatch(/,$/);
  });

  it("handles a single word longer than the provider limit", () => {
    const input = "a".repeat(450);
    const chunks = splitSpeechText(input);

    expect(chunks.map((chunk) => chunk.length)).toEqual([200, 200, 50]);
  });

  it("returns no chunks for empty speech", () => {
    expect(splitSpeechText("   ")).toEqual([]);
  });
});

describe("combineWavFiles", () => {
  it("joins PCM audio data and rebuilds a valid RIFF header", () => {
    const first = createPcmWav(Buffer.from([1, 2]));
    const second = createPcmWav(Buffer.from([3, 4]));
    const combined = combineWavFiles([first, second]);

    expect(combined.toString("ascii", 0, 4)).toBe("RIFF");
    expect(combined.toString("ascii", 8, 12)).toBe("WAVE");
    expect(combined.readUInt32LE(4)).toBe(combined.length - 8);
    expect(combined.toString("ascii", 36, 40)).toBe("data");
    expect(combined.readUInt32LE(40)).toBe(4);
    expect(combined.subarray(44)).toEqual(Buffer.from([1, 2, 3, 4]));
  });

  it("trims only short silent edges while preserving the voice samples", () => {
    const samples = Buffer.alloc(810 * 2);
    for (let index = 400; index < 410; index += 1) samples.writeInt16LE(1200, index * 2);
    const combined = combineWavFiles([createPcmWav(samples)]);
    const data = combined.subarray(44);
    expect(data.length).toBeLessThan(samples.length);
    expect([...Array(data.length / 2)].some((_, index) => data.readInt16LE(index * 2) === 1200)).toBe(true);
  });

  it("adds a short natural pause after sentence-sized audio segments", () => {
    const first = createPcmWav(Buffer.from([1, 2]));
    const second = createPcmWav(Buffer.from([3, 4]));
    const combined = combineWavFiles([first, second], ["Hello, sir.", "How can I help?"]);
    const dataLength = combined.readUInt32LE(40);
    // At 16 kHz, 125 ms is 2,000 silent PCM frames (4,000 bytes).
    expect(dataLength).toBe(2 + 4000 + 2);
    expect(combined.subarray(46, 46 + 4000).every((byte) => byte === 0)).toBe(true);
  });

  it("rejects WAV segments with incompatible audio formats", () => {
    const first = createPcmWav(Buffer.from([1, 2]), 1);
    const second = createPcmWav(Buffer.from([3, 4]), 2);

    expect(() => combineWavFiles([first, second])).toThrowError(
      expect.objectContaining({ code: "AI_TTS_AUDIO_INVALID" })
    );
  });

  it("rejects malformed audio", () => {
    expect(() => combineWavFiles([Buffer.from("not-a-wav")])).toThrowError(
      expect.objectContaining({ code: "AI_TTS_AUDIO_INVALID" })
    );
  });
});
