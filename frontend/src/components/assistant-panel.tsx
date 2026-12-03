"use client";

import { useEffect, useState } from "react";
import PushToTalk from "@/components/push-to-talk";
import { useConversation } from "@/components/conversation-provider";
import { apiFetch } from "@/lib/api-client";
import type { Settings, SpeechLanguage, SpeechVoiceId } from "@/types/api";
import styles from "./assistant-panel.module.css";

const defaults: Pick<Settings, "speechLanguage" | "speechVoiceId"> = {
  speechLanguage: "en",
  speechVoiceId: "cymHWdiF8WjUCg6vvFxx"
};

export default function AssistantPanel() {
  const { sendMessage, messages } = useConversation();
  const [preferences, setPreferences] = useState(defaults);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void apiFetch<Settings>("/api/v1/settings").then((settings) => {
      if (active) setPreferences({
        speechLanguage: settings.speechLanguage as SpeechLanguage,
        speechVoiceId: settings.speechVoiceId as SpeechVoiceId
      });
    }).catch(() => {
      if (active) setNotice("Could not load saved voice settings. Using the default Vane English voice.");
    }).finally(() => {
      if (active) setSettingsLoaded(true);
    });
    return () => { active = false; };
  }, []);

  return (
    <main className={styles.page}>
      <div className={styles.backgroundBeam} aria-hidden="true" />
      <header className={styles.header}>
        <span className={styles.eyebrow}>LIVE VOICE MODE</span>
        <h1>Speak Live with JARVIS</h1>
        <p>Talk naturally. Your words and JARVIS's spoken replies appear here.</p>
      </header>
      {!settingsLoaded && <p className={styles.loading}>Loading your saved voice settings...</p>}
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {settingsLoaded && <PushToTalk
        speechLanguage={preferences.speechLanguage}
        speechVoiceId={preferences.speechVoiceId}
        messages={messages}
        onVoiceMessage={(text, language) => sendMessage(text, language)}
      />}
      <footer className={styles.footer}>
        <span>Live voice session</span>
        <a href="/chat">Text with JARVIS</a><a href="/settings">Change voice in Settings</a>
      </footer>
    </main>
  );
}
