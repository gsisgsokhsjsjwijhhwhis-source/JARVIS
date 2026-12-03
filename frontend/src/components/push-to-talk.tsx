"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Pause, Play, ShieldCheck, Volume2, BrainCircuit, AudioLines } from "lucide-react";
import type { ChatMessage } from "@/lib/chat-reducer";
import type { SpeechLanguage, SpeechVoiceId } from "@/types/api";
import styles from "./push-to-talk.module.css";
import {
  classifyBargeIn,
  getSpeechRecognitionConstructor,
  prepareSpeechPlayback,
  speakText,
  stopSpeaking,
  type SpeechRecognitionLike
} from "@/lib/speech";

const voiceNames: Record<SpeechVoiceId, string> = {
  "cymHWdiF8WjUCg6vvFxx": "Vane",
  "6WwXjDDEMyNmFG95zycZ": "Eldrin",
  "P1bg08DkjqiVEzOn76yG": "Viraj"
};
const recognitionLangMap: Record<SpeechLanguage, string> = {
  en: "en-US",
  hi: "hi-IN",
  kn: "kn-IN"
};
const languageLabels: Record<SpeechLanguage, string> = {
  en: "ENGLISH",
  hi: "HINDI",
  kn: "KANNADA"
};
type VoicePhase = "idle" | "listening" | "paused" | "thinking" | "speaking";
const waveBars = Array.from({ length: 23 }, (_, index) => index);

export default function PushToTalk({
  onVoiceMessage,
  speechLanguage,
  speechVoiceId,
  messages
}: {
  onVoiceMessage: (text: string, language: SpeechLanguage) => Promise<string | null>;
  speechLanguage: SpeechLanguage;
  speechVoiceId: SpeechVoiceId;
  messages: ChatMessage[];
}) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const liveRef = useRef(false);
  const pausedRef = useRef(false);
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const assistantTextRef = useRef("");
  const pendingTextRef = useRef("");
  const lastInterimRef = useRef("");
  const sendTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionIdRef = useRef(0);
  const historyEndRef = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [supported, setSupported] = useState(true);
  const [message, setMessage] = useState("Press Start Voice and speak naturally. JARVIS will answer aloud.");
  const [voiceNotice, setVoiceNotice] = useState("");
  const [draftTranscript, setDraftTranscript] = useState("");

  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, draftTranscript]);

  function clearTimers() {
    if (sendTimerRef.current) clearTimeout(sendTimerRef.current);
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    sendTimerRef.current = null;
    restartTimerRef.current = null;
  }

  function scheduleSubmission(delay = 320) {
    if (sendTimerRef.current) clearTimeout(sendTimerRef.current);
    if (pendingTextRef.current.trim()) {
      sendTimerRef.current = setTimeout(() => {
        void submitRecognizedSpeech(sessionIdRef.current);
      }, delay);
    }
  }

  function interruptCurrentReply() {
    speakingRef.current = false;
    assistantTextRef.current = "";
    stopSpeaking();
    sessionIdRef.current += 1;
    busyRef.current = false;
  }

  function handleSpeechDuringPlayback(recognizedText: string, isFinal: boolean) {
    const classification = classifyBargeIn(recognizedText, assistantTextRef.current, speechLanguage);

    if (classification.kind === "ignore") return;

    if (classification.kind === "stop") {
      interruptCurrentReply();
      pendingTextRef.current = "";
      setDraftTranscript("");
      clearTimers();
      setPhase("listening");
      setMessage(speechLanguage === "hi" ? "रुक गया सर। मैं सुन रहा हूँ।" : "Stopped, sir. I'm listening.");
      return;
    }

    // Stop the current audio on interim speech, not after the browser finishes
    // the sentence. Keep recognition running so the full question is captured.
    interruptCurrentReply();
    setVoiceNotice("");
    setPhase("listening");
    setMessage(speechLanguage === "hi" ? "जी सर, बोलिए।" : "I'm listening, sir.");
    if (isFinal) {
      pendingTextRef.current = [pendingTextRef.current, classification.text].filter(Boolean).join(" ").trim();
      setDraftTranscript(pendingTextRef.current);
      scheduleSubmission(280);
    } else {
      setDraftTranscript(classification.text);
    }
  }

  function launchRecognition() {
    if (!liveRef.current || pausedRef.current || (busyRef.current && !speakingRef.current) || recognitionRef.current) return;
    const Constructor = getSpeechRecognitionConstructor();
    if (!Constructor) {
      liveRef.current = false;
      setSupported(false);
      setPhase("idle");
      setMessage("Live speech recognition is not available in this browser. Use Chrome or Edge with microphone permission.");
      return;
    }

    try {
      const recognition = new Constructor();
      const processedFinalResults = new Set<number>();
      recognitionRef.current = recognition;
      recognition.lang = recognitionLangMap[speechLanguage] ?? "en-US";
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        const finalParts: string[] = [];
        const interimParts: string[] = [];
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const words = result?.[0]?.transcript?.trim();
          if (!words) continue;
          if (result.isFinal) {
            if (!processedFinalResults.has(index)) {
              processedFinalResults.add(index);
              finalParts.push(words);
            }
          } else {
            interimParts.push(words);
          }
        }

        if (speakingRef.current) {
          const heardText = [...finalParts, ...interimParts].join(" ").trim();
          if (heardText) handleSpeechDuringPlayback(heardText, finalParts.length > 0);
          return;
        }

        if (finalParts.length) {
          pendingTextRef.current = [pendingTextRef.current, ...finalParts].filter(Boolean).join(" ").trim();
          lastInterimRef.current = "";
        }
        const liveWords = interimParts.join(" ").trim();
        if (!finalParts.length) lastInterimRef.current = liveWords;
        setDraftTranscript([pendingTextRef.current, liveWords].filter(Boolean).join(" ").trim());
        if (finalParts.length) scheduleSubmission();
      };

      recognition.onerror = (event) => {
        if (event.error === "no-speech" || event.error === "aborted") return;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          liveRef.current = false;
          speakingRef.current = false;
          setPhase("idle");
          setMessage("Microphone permission was denied. Allow microphone access in Chrome and retry.");
          return;
        }
        if (event.error === "network") {
          liveRef.current = false;
          speakingRef.current = false;
          setPhase("idle");
          setMessage("The browser speech-recognition service is unavailable. Check your connection and retry.");
        } else {
          setMessage("Speech recognition stopped: " + event.error + ".");
        }
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        if (liveRef.current && !pausedRef.current && !busyRef.current && !speakingRef.current && lastInterimRef.current.trim()) {
          pendingTextRef.current = [pendingTextRef.current, lastInterimRef.current].filter(Boolean).join(" ").trim();
          lastInterimRef.current = "";
          scheduleSubmission(200);
        }
        if (liveRef.current && !pausedRef.current && (!busyRef.current || speakingRef.current)) {
          restartTimerRef.current = setTimeout(launchRecognition, 120);
        }
      };

      recognition.start();
      if (!speakingRef.current) {
        setPhase("listening");
        setMessage(speechLanguage === "hi" ? "मैं सुन रहा हूँ। बोलिए।" : "Listening. Speak naturally.");
      }
    } catch {
      recognitionRef.current = null;
      if (liveRef.current) {
        liveRef.current = false;
        speakingRef.current = false;
        setPhase("idle");
        setMessage("The browser could not start microphone capture. Check the microphone permission and retry.");
      }
    }
  }

  async function submitRecognizedSpeech(sessionId: number) {
    if (busyRef.current || !liveRef.current || sessionId !== sessionIdRef.current) return;
    const spokenText = pendingTextRef.current.trim();
    pendingTextRef.current = "";
    if (!spokenText) return;

    busyRef.current = true;
    speakingRef.current = false;
    assistantTextRef.current = "";
    clearTimers();
    setDraftTranscript("");
    setVoiceNotice("");
    setPhase("thinking");
    setMessage(speechLanguage === "hi" ? "JARVIS जवाब तैयार कर रहा है..." : "JARVIS is preparing your reply...");
    recognitionRef.current?.stop();

    try {
      const answer = await onVoiceMessage(spokenText, speechLanguage);
      if (!answer && liveRef.current && sessionId === sessionIdRef.current) {
        setVoiceNotice("JARVIS could not get a reply. Check the conversation history.");
      } else if (answer && liveRef.current && sessionId === sessionIdRef.current) {
        assistantTextRef.current = answer;
        speakingRef.current = true;
        setPhase("speaking");
        setMessage(speechLanguage === "hi" ? "JARVIS बोल रहा है। बीच में बोलकर रोक सकते हैं।" : "JARVIS is speaking. Start talking to interrupt.");
        // Open the microphone for barge-in only after audio is actually playing.
        await speakText(answer, speechLanguage, () => launchRecognition());
        speakingRef.current = false;
        assistantTextRef.current = "";
      }
    } catch (error) {
      if (liveRef.current && sessionId === sessionIdRef.current) {
        speakingRef.current = false;
        assistantTextRef.current = "";
        setVoiceNotice(error instanceof Error ? error.message : "JARVIS voice output failed.");
        setMessage("JARVIS could not play the selected ElevenLabs voice. Listening will resume.");
      }
    } finally {
      if (sessionId === sessionIdRef.current) {
        speakingRef.current = false;
        busyRef.current = false;
        if (liveRef.current) {
          if (pausedRef.current) {
            setPhase("paused");
            setMessage("Live voice session paused. Press Resume to continue.");
          } else {
            setPhase("listening");
            setMessage(speechLanguage === "hi" ? "मैं फिर से सुन रहा हूँ।" : speechLanguage === "kn" ? "ನಾನು ಮತ್ತೆ ಕೇಳುತ್ತಿದ್ದೇನೆ." : "Listening again. Continue speaking.");
            if (pendingTextRef.current.trim()) {
              scheduleSubmission(120);
            } else if (!recognitionRef.current) {
              restartTimerRef.current = setTimeout(launchRecognition, 120);
            }
          }
        } else {
          setPhase("idle");
        }
      }
    }
  }

  function startListening() {
    if (liveRef.current || !supported) return;
    clearTimers();
    sessionIdRef.current += 1;
    pendingTextRef.current = "";
    lastInterimRef.current = "";
    setDraftTranscript("");
    assistantTextRef.current = "";
    liveRef.current = true;
    pausedRef.current = false;
    busyRef.current = false;
    speakingRef.current = false;
    setVoiceNotice("");
    setPhase("listening");
    setMessage("Starting microphone...");
    prepareSpeechPlayback();
    launchRecognition();
  }

  function togglePause() {
    if (!liveRef.current) return;
    if (pausedRef.current) {
      pausedRef.current = false;
      setPhase("listening");
      setMessage(speechLanguage === "hi" ? "मैं सुन रहा हूँ। बोलिए।" : speechLanguage === "kn" ? "ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ. ಮಾತನಾಡಿ." : "Listening. Speak naturally.");
      prepareSpeechPlayback();
      launchRecognition();
      return;
    }
    pausedRef.current = true;
    clearTimers();
    speakingRef.current = false;
    busyRef.current = false;
    sessionIdRef.current += 1;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopSpeaking();
    setPhase("paused");
    setMessage("Live voice session paused. Press Resume to continue.");
  }

  function stopListening() {
    liveRef.current = false;
    pausedRef.current = false;
    sessionIdRef.current += 1;
    busyRef.current = false;
    speakingRef.current = false;
    assistantTextRef.current = "";
    clearTimers();
    pendingTextRef.current = "";
    lastInterimRef.current = "";
    setDraftTranscript("");
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopSpeaking();
    setPhase("idle");
    setMessage("Live voice session stopped. The microphone is no longer active.");
  }

  useEffect(() => () => {
    liveRef.current = false;
    sessionIdRef.current += 1;
    busyRef.current = false;
    speakingRef.current = false;
    assistantTextRef.current = "";
    clearTimers();
    recognitionRef.current?.abort();
    stopSpeaking();
  }, []);

  const active = phase !== "idle";
  const paused = phase === "paused";
  const phaseTitle = phase === "listening" ? "Listening..."
    : phase === "paused" ? "Paused"
    : phase === "thinking" ? "Thinking..."
    : phase === "speaking" ? "JARVIS is speaking"
    : "Ready when you are";
  const visibleMessages = messages.slice(-8);

  return (
    <section className={styles.panel} aria-label="JARVIS live voice assistant">
      <div className={styles.ambientGlow} aria-hidden="true" />
      <div className={styles.eyebrow}>JARVIS LIVE VOICE · {languageLabels[speechLanguage]} · {voiceNames[speechVoiceId]}</div>
      <div className={active ? styles.stage + " " + styles.stageActive : styles.stage} aria-hidden="true">
        <div className={styles.verticalBeam} />
        <div className={styles.orb}><AudioLines size={42} strokeWidth={1.65} /></div>
        <div className={styles.micHalo}>
          <span className={styles.micRing} />
          <span className={styles.micCore}><Mic size={34} strokeWidth={1.8} /></span>
        </div>
        <div className={styles.wave}>
          {waveBars.map((bar) => <span key={bar} style={{ "--bar-index": bar } as React.CSSProperties} />)}
        </div>
      </div>
      <h2 className={styles.title}>{phaseTitle}</h2>
      <p className={styles.message} role="status" aria-live="polite">{message}</p>
      {voiceNotice && <div className={styles.notice} role="alert">{voiceNotice}</div>}
      {draftTranscript && (
        <div className={styles.liveTranscript} aria-live="polite">
          <span>YOU · {speechLanguage === "hi" ? "आपकी बात" : "LIVE TRANSCRIPT"}</span>
          <p>{draftTranscript}</p>
        </div>
      )}
      <div className={styles.conversationHistory} aria-label="Voice conversation history">
        <div className={styles.historyHeading}>CONVERSATION HISTORY</div>
        {visibleMessages.length === 0
          ? <p className={styles.historyEmpty}>Your spoken messages and JARVIS replies will appear here.</p>
          : visibleMessages.map((item) => (
            <article className={item.role === "user" ? styles.historyUser : styles.historyAssistant} key={item.id}>
              <span>{item.role === "user" ? "YOU" : "JARVIS"}</span>
              <p>{item.text}</p>
            </article>
          ))}
        <div ref={historyEndRef} />
      </div>
      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
        {active && (
          <button
            type="button"
            className={styles.control}
            onClick={togglePause}
            aria-label={paused ? "Resume voice session" : "Pause voice session"}
          >
            {paused ? <Play size={18} /> : <Pause size={18} />}
            <span>{paused ? "Resume" : "Pause"}</span>
          </button>
        )}
        <button
          type="button"
          className={active ? styles.controlStop : styles.control}
          onClick={active ? stopListening : startListening}
          disabled={!supported}
          aria-label={active ? "Stop voice session" : "Start voice session"}
        >
          {active ? <MicOff size={18} /> : <Mic size={19} />}
          <span>{active ? "Stop Voice" : "Start Voice"}</span>
        </button>
      </div>
      <div className={styles.privacyNote}><ShieldCheck size={14} /> Microphone access starts only after you press Start Voice. JARVIS does not save microphone recordings to permanent storage.</div>
      {phase === "thinking" && <span className={styles.phaseNote}><BrainCircuit size={14} /> Processing your request</span>}
      {phase === "speaking" && <span className={styles.phaseNote}><Volume2 size={14} /> Speaking · Interrupt by talking</span>}
    </section>
  );
}
