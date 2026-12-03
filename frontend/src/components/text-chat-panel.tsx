"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, ExternalLink, LoaderCircle, MessageSquare, Mic } from "lucide-react";
import { useConversation } from "@/components/conversation-provider";
import { apiFetch } from "@/lib/api-client";
import { safeExternalUrl } from "@/lib/format";
import type { Settings, SpeechLanguage } from "@/types/api";
import styles from "./text-chat-panel.module.css";

const languageLabels: Record<SpeechLanguage, string> = {
  en: "ENGLISH",
  hi: "HINDI",
  kn: "KANNADA"
};

export default function TextChatPanel() {
  const { messages, isSending, sendMessage } = useConversation();
  const [draft, setDraft] = useState("");
  const [speechLanguage, setSpeechLanguage] = useState<SpeechLanguage>("en");
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    let active = true;
    void apiFetch<Settings>("/api/v1/settings").then((settings) => {
      if (active && settings.speechLanguage) setSpeechLanguage(settings.speechLanguage);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || isSending) return;
    setDraft("");
    await sendMessage(message, speechLanguage);
    inputRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>TEXT MODE · {languageLabels[speechLanguage]}</span>
          <h1>Text with JARVIS</h1>
          <p>Type a message and press Enter. This screen will not turn on your microphone or speak aloud.</p>
        </div>
        <Link className={styles.liveLink} href="/assistant"><Mic size={15} /> Speak Live JARVIS</Link>
      </header>

      <section className={styles.conversation} aria-label="Text conversation" aria-live="polite">
        {messages.length === 0 ? (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}><MessageSquare size={23} /></div>
            <h2>Start a text conversation</h2>
            <p>Ask a question or request an explanation. JARVIS will reply here in text.</p>
          </div>
        ) : messages.map((item) => (
          <article key={item.id} className={item.role === "user" ? styles.userMessage : styles.assistantMessage}>
            <span className={styles.sender}>{item.role === "user" ? "YOU" : "JARVIS"}</span>
            <p>{item.text}</p>
            {item.sources && item.sources.length > 0 && (
              <div className={styles.sources}>
                {item.sources.map((source, index) => {
                  const url = source.url ? safeExternalUrl(source.url) : null;
                  return url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" key={url + index}>
                      {source.label} <ExternalLink size={12} />
                    </a>
                  ) : <span key={source.label + index}>{source.label}</span>;
                })}
              </div>
            )}
          </article>
        ))}
        {isSending && <div className={styles.thinking}><LoaderCircle className="spin" size={15} /> JARVIS is preparing a reply...</div>}
        <div ref={endRef} />
      </section>

      <form className={styles.composer} onSubmit={submit}>
        <textarea ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)}
          onKeyDown={handleKeyDown} rows={3} maxLength={4000}
          placeholder="Type a message to JARVIS..." aria-label="Type a message to JARVIS" />
        <div className={styles.composerFooter}>
          <span>Enter to send · Shift + Enter for a new line</span>
          <button type="submit" disabled={!draft.trim() || isSending} aria-label="Send message">
            {isSending ? <LoaderCircle className="spin" size={16} /> : <ArrowUp size={17} />}
            <span>Send</span>
          </button>
        </div>
      </form>
      <p className={styles.privacy}>Text conversations are temporary and are not saved as long-term memory.</p>
    </main>
  );
}
