import { apiFetchAudioStream } from "@/lib/api-client";

export interface SpeechResultAlternative { transcript: string }
export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<SpeechResultAlternative> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
export type SpeechOutputSource = "cloud";

export type BargeInResult =
  | { kind: "stop" }
  | { kind: "question"; text: string }
  | { kind: "ignore" };

function normalizeRecognizedSpeech(value: string): string {
  return value.toLocaleLowerCase("en-US")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function classifyBargeIn(transcript: string, currentAssistantText: string, languageCode: "en" | "hi" | "kn" = "en"): BargeInResult {
  const normalized = normalizeRecognizedSpeech(transcript);
  if (!normalized) return { kind: "ignore" };

  const englishStopPrefix = /^(?:(?:hey|hi|hello) )?jarvis\s+(?:stop|cancel|quiet|be quiet|stop talking|stop speaking)$/;
  const englishStopSuffix = /^(?:stop|cancel|quiet|be quiet|stop talking|stop speaking)\s+jarvis$/;
  const hindiStop = /^(?:हे )?(?:जार्विस )?(?:रुको|रुकिए|बंद करो|चुप|बोलना बंद करो)(?: जार्विस)?$/u;
  const kannadaStop = /^(?:ಜಾರ್ವಿಸ್ )?(?:ನಿಲ್ಲಿಸು|ನಿಲ್ಲು|ಸಾಕು|ಮಾತನಾಡುವುದನ್ನು ನಿಲ್ಲಿಸು)(?: ಜಾರ್ವಿಸ್)?$/u;
  if (
    englishStopPrefix.test(normalized) ||
    englishStopSuffix.test(normalized) ||
    (languageCode === "hi" && hindiStop.test(normalized)) ||
    (languageCode === "kn" && kannadaStop.test(normalized))
  ) {
    return { kind: "stop" };
  }

  const assistantText = normalizeRecognizedSpeech(currentAssistantText);
  // Avoid hearing JARVIS's own speaker output as a new user question.
  if (normalized.length >= 3 && assistantText.includes(normalized)) return { kind: "ignore" };

  const greetingWakeMatch = normalized.match(/^(hi|hello|hey)\s+jarvis$/);
  if (greetingWakeMatch?.[1]) {
    return { kind: "question", text: greetingWakeMatch[1] };
  }

  const wakeWord = normalized.match(/^(?:(?:hey|hi|hello) )?jarvis(?:\s+|$)/);
  const question = wakeWord ? normalized.slice(wakeWord[0].length).trim() : normalized;
  if (!question) return { kind: "ignore" };
  if (languageCode === "hi" && /[\u0900-\u097F]/u.test(question)) return { kind: "question", text: question };
  if (languageCode === "kn" && /[\u0C80-\u0CFF]/u.test(question)) return { kind: "question", text: question };
  if (question === "hi" || question === "hello" || question === "hey") return { kind: "question", text: question };

  const isCommand = wakeWord !== null ||
    /^(?:what|whats|what is|what are|who|when|where|why|how|tell me|show me|search|find|explain|remind me|set a reminder|create a reminder|check|give me|get me)\b/.test(question);
  return isCommand
    ? { kind: "question", text: question }
    : { kind: "ignore" };
}

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

const maleVoicePattern = /(?:microsoft\s+)?(?:david|daniel|mark|guy|james|alex|ryan|fred|tom|george|aaron|oliver|liam|ravi|prabhat|arjun)(?:\b|\s)|google\s+(?:uk|us)\s+english\s+male\b/i;
const femaleVoicePattern = /(?:zira|aria|jenny|samantha|susan|heera|sarah|karen|victoria|ava|serena|hazel|female)/i;

export function selectMaleVoice(voices: SpeechSynthesisVoice[], languageCode: "en" | "hi" | "kn" = "en"): SpeechSynthesisVoice | null {
  const languagePattern = languageCode === "hi"
    ? /^hi(?:-|_)/i
    : languageCode === "kn"
      ? /^kn(?:-|_)/i
      : /^en(?:-|_)/i;
  const matchingVoices = voices.filter((voice) => languagePattern.test(voice.lang));
  return matchingVoices.find((voice) => maleVoicePattern.test(voice.name))
    ?? matchingVoices.find((voice) => !femaleVoicePattern.test(voice.name))
    ?? null;
}

let speechUnlockContext: AudioContext | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeSpeechController: AbortController | null = null;
let activeStreamReader: ReadableStreamDefaultReader<Uint8Array> | null = null;

export function prepareSpeechPlayback(): void {
  if (typeof window === "undefined") return;
  try {
    if (!speechUnlockContext) speechUnlockContext = new window.AudioContext();
    if (speechUnlockContext.state === "suspended") {
      void speechUnlockContext.resume().catch(() => undefined);
    }
  } catch {
    // MediaSource playback still works where a Web Audio context is unavailable.
  }
}

function waitForSourceOpen(mediaSource: MediaSource, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (mediaSource.readyState === "open") return resolve();
    const cleanup = () => {
      mediaSource.removeEventListener("sourceopen", onOpen);
      mediaSource.removeEventListener("sourceclose", onClose);
      signal.removeEventListener("abort", onAbort);
    };
    const onOpen = () => { cleanup(); resolve(); };
    const onClose = () => { cleanup(); reject(new Error("The audio stream closed before playback started.")); };
    const onAbort = () => { cleanup(); reject(new DOMException("Speech playback was stopped.", "AbortError")); };
    mediaSource.addEventListener("sourceopen", onOpen, { once: true });
    mediaSource.addEventListener("sourceclose", onClose, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
  });
}

function appendAudioChunk(sourceBuffer: SourceBuffer, bytes: Uint8Array, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      sourceBuffer.removeEventListener("updateend", onUpdateEnd);
      sourceBuffer.removeEventListener("error", onError);
      signal.removeEventListener("abort", onAbort);
    };
    const onUpdateEnd = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error("JARVIS audio could not be decoded by this browser.")); };
    const onAbort = () => { cleanup(); reject(new DOMException("Speech playback was stopped.", "AbortError")); };
    sourceBuffer.addEventListener("updateend", onUpdateEnd, { once: true });
    sourceBuffer.addEventListener("error", onError, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) return onAbort();
    try {
      const bufferCopy = new Uint8Array(bytes.byteLength);
      bufferCopy.set(bytes);
      sourceBuffer.appendBuffer(bufferCopy.buffer);
    } catch (error) {
      cleanup();
      reject(error instanceof Error ? error : new Error("The browser rejected a JARVIS audio segment."));
    }
  });
}

function waitForAudioEnd(audio: HTMLAudioElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      signal.removeEventListener("abort", onAbort);
    };
    const onEnded = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error("JARVIS audio playback failed.")); };
    const onAbort = () => { cleanup(); resolve(); };
    audio.addEventListener("ended", onEnded, { once: true });
    audio.addEventListener("error", onError, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
  });
}

async function playStreamWithMediaSource(
  stream: ReadableStream<Uint8Array>,
  controller: AbortController,
  onPlaybackStart?: () => void
): Promise<void> {
  if (typeof window === "undefined" || typeof MediaSource === "undefined" ||
      !MediaSource.isTypeSupported("audio/mpeg")) {
    const blob = await new Response(stream).blob();
    if (controller.signal.aborted) return;
    await playBlob(blob, controller, onPlaybackStart);
    return;
  }

  const mediaSource = new MediaSource();
  const objectUrl = URL.createObjectURL(mediaSource);
  const audio = new Audio();
  audio.preload = "auto";
  audio.src = objectUrl;
  activeAudio = audio;
  activeObjectUrl = objectUrl;

  const reader = stream.getReader();
  activeStreamReader = reader;
  let playbackEnd: Promise<void> | null = null;
  let firstChunk = true;
  let playbackBlocked = false;
  const bufferedChunks: Uint8Array[] = [];
  let totalBytes = 0;
  let pending = new Uint8Array(0);

  const onAbort = () => {
    void reader.cancel().catch(() => undefined);
    audio.pause();
    if (mediaSource.readyState === "open") {
      try { mediaSource.endOfStream(); } catch { /* The media source may already be closing. */ }
    }
  };
  controller.signal.addEventListener("abort", onAbort, { once: true });

  try {
    await waitForSourceOpen(mediaSource, controller.signal);
    if (controller.signal.aborted) return;
    const sourceBuffer = mediaSource.addSourceBuffer("audio/mpeg");
    const append = async (chunk: Uint8Array) => {
      if (!chunk.length) return;
      bufferedChunks.push(chunk.slice());
      await appendAudioChunk(sourceBuffer, chunk, controller.signal);
      if (firstChunk) {
        firstChunk = false;
        try {
          await audio.play();
          playbackEnd = waitForAudioEnd(audio, controller.signal);
          onPlaybackStart?.();
        } catch {
          playbackBlocked = true;
        }
      }
    };

    while (!controller.signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 20_000_000) throw new Error("JARVIS returned an oversized audio stream.");
      const combined = new Uint8Array(pending.length + value.length);
      combined.set(pending, 0);
      combined.set(value, pending.length);
      let offset = 0;
      while (combined.length - offset >= 8192) {
        const chunk = combined.slice(offset, offset + 8192);
        await append(chunk);
        offset += 8192;
      }
      pending = combined.slice(offset);
    }

    if (controller.signal.aborted) return;
    if (pending.length) await append(pending);
    if (!totalBytes) throw new Error("ElevenLabs returned an empty audio stream.");
    if (mediaSource.readyState === "open") mediaSource.endOfStream();
    if (firstChunk) throw new Error("ElevenLabs returned no playable audio.");
    if (playbackBlocked) {
      audio.pause();
      const audioParts = bufferedChunks.map((chunk) => {
        const copy = new Uint8Array(chunk.byteLength);
        copy.set(chunk);
        return copy.buffer;
      });
      await playBlobWithWebAudio(new Blob(audioParts, { type: "audio/mpeg" }), controller, onPlaybackStart);
    } else if (playbackEnd) {
      await playbackEnd;
    }
  } finally {
    controller.signal.removeEventListener("abort", onAbort);
    if (activeStreamReader === reader) activeStreamReader = null;
    try { reader.releaseLock(); } catch { /* The stream may already be canceled. */ }
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(objectUrl);
    if (activeAudio === audio) activeAudio = null;
    if (activeObjectUrl === objectUrl) activeObjectUrl = null;
  }
}

async function playBlobWithWebAudio(
  blob: Blob,
  controller: AbortController,
  onPlaybackStart?: () => void
): Promise<void> {
  if (controller.signal.aborted) return;
  const context = speechUnlockContext ?? new window.AudioContext();
  speechUnlockContext = context;
  if (context.state === "suspended") await context.resume();
  if (controller.signal.aborted) return;
  const decoded = await context.decodeAudioData(await blob.arrayBuffer());
  if (controller.signal.aborted) return;

  const source = context.createBufferSource();
  source.buffer = decoded;
  source.connect(context.destination);
  activeBufferSource = source;
  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      source.removeEventListener("ended", onEnded);
      controller.signal.removeEventListener("abort", onAbort);
      if (activeBufferSource === source) activeBufferSource = null;
    };
    const onEnded = () => { cleanup(); resolve(); };
    const onAbort = () => {
      try { source.stop(); } catch { /* The source may already have ended. */ }
      cleanup();
      resolve();
    };
    source.addEventListener("ended", onEnded, { once: true });
    controller.signal.addEventListener("abort", onAbort, { once: true });
    if (controller.signal.aborted) return onAbort();
    try {
      source.start();
      onPlaybackStart?.();
    } catch (error) {
      cleanup();
      reject(error instanceof Error ? error : new Error("JARVIS audio could not start."));
    }
  });
}

async function playBlob(
  blob: Blob,
  controller: AbortController,
  onPlaybackStart?: () => void
): Promise<void> {
  const objectUrl = URL.createObjectURL(blob);
  const audio = new Audio(objectUrl);
  audio.preload = "auto";
  activeAudio = audio;
  activeObjectUrl = objectUrl;
  try {
    if (controller.signal.aborted) return;
    try {
      await audio.play();
      onPlaybackStart?.();
      await waitForAudioEnd(audio, controller.signal);
    } catch {
      if (controller.signal.aborted) return;
      await playBlobWithWebAudio(blob, controller, onPlaybackStart);
    }
  } finally {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(objectUrl);
    if (activeAudio === audio) activeAudio = null;
    if (activeObjectUrl === objectUrl) activeObjectUrl = null;
  }
}

export async function speakText(
  text: string,
  languageCode: "en" | "hi" | "kn" = "en",
  onPlaybackStart?: () => void,
  voiceId?: string
): Promise<SpeechOutputSource> {
  const content = text.trim().slice(0, 3000);
  if (!content || typeof window === "undefined") return "cloud";
  stopSpeaking();

  const controller = new AbortController();
  activeSpeechController = controller;
  try {
    const payload: Record<string, unknown> = { text: content };
    if (voiceId) {
      payload.voiceId = voiceId;
      payload.language = languageCode;
    }
    const stream = await apiFetchAudioStream("/api/v1/assistant/speech", {
      method: "POST",
      body: JSON.stringify(payload),
      signal: controller.signal
    }, 45_000);
    if (controller.signal.aborted) return "cloud";
    await playStreamWithMediaSource(stream, controller, onPlaybackStart);
    return "cloud";
  } catch (error) {
    if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return "cloud";
    throw error instanceof Error ? error : new Error("JARVIS cloud voice playback failed.");
  } finally {
    if (activeSpeechController === controller) activeSpeechController = null;
  }
}

export function stopSpeaking(): void {
  activeSpeechController?.abort();
  activeSpeechController = null;
  void activeStreamReader?.cancel().catch(() => undefined);
  activeStreamReader = null;
  if (activeBufferSource) {
    try { activeBufferSource.stop(); } catch { /* The source may already have ended. */ }
    activeBufferSource = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.removeAttribute("src");
    activeAudio.load();
    activeAudio = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
}
