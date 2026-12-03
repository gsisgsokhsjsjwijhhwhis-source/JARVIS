"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, Save, Settings2, ShieldCheck, Square, Volume2 } from "lucide-react";
import PageHeading from "@/components/page-heading";
import { apiFetch } from "@/lib/api-client";
import { prepareSpeechPlayback, speakText, stopSpeaking } from "@/lib/speech";
import type { Settings, SpeechLanguage, SpeechVoiceId } from "@/types/api";

const timeZones = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles", "Australia/Sydney"];

const voiceChoices: Record<SpeechVoiceId, { id: SpeechVoiceId; name: string; label: string; language: SpeechLanguage }> = {
  cymHWdiF8WjUCg6vvFxx: {
    id: "cymHWdiF8WjUCg6vvFxx",
    name: "Vane - Rugged and gravelly",
    label: "English · American · Male",
    language: "en"
  },
  "6WwXjDDEMyNmFG95zycZ": {
    id: "6WwXjDDEMyNmFG95zycZ",
    name: "Eldrin - Clear and Balanced",
    label: "English · Male",
    language: "en"
  },
  P1bg08DkjqiVEzOn76yG: {
    id: "P1bg08DkjqiVEzOn76yG",
    name: "Viraj - Rich and Soft",
    label: "Hindi · Male",
    language: "hi"
  }
};

const voiceChoiceList = Object.values(voiceChoices);

export default function SettingsPanel() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [location, setLocation] = useState("India");
  const [unit, setUnit] = useState<"CELSIUS" | "FAHRENHEIT">("CELSIUS");
  const [speechLanguage, setSpeechLanguage] = useState<SpeechLanguage>("en");
  const [speechVoiceId, setSpeechVoiceId] = useState<SpeechVoiceId>("cymHWdiF8WjUCg6vvFxx");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const selectedVoice = voiceChoices[speechVoiceId] ?? voiceChoices.cymHWdiF8WjUCg6vvFxx;

  useEffect(() => {
    let active = true;
    void apiFetch<Settings>("/api/v1/settings").then((result) => {
      if (!active) return;
      setSettings(result);
      setTimezone(result.timezone || "Asia/Kolkata");
      setLocation(result.preferredLocation || "India");
      setUnit(result.temperatureUnit);
      setSpeechLanguage(result.speechLanguage ?? "en");
      if (result.speechVoiceId && result.speechVoiceId in voiceChoices) {
        setSpeechVoiceId(result.speechVoiceId);
      }
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Settings could not be loaded.");
    }).finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      stopSpeaking();
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const result = await apiFetch<Settings>("/api/v1/settings", {
        method: "PATCH",
        body: JSON.stringify({
          timezone,
          preferredLocation: location.trim() || "India",
          temperatureUnit: unit,
          speechLanguage,
          speechVoiceId: selectedVoice.id
        })
      });
      setSettings(result);
      setSpeechLanguage(result.speechLanguage);
      if (result.speechVoiceId in voiceChoices) {
        setSpeechVoiceId(result.speechVoiceId);
      }
      const savedVoice = voiceChoices[result.speechVoiceId] ?? selectedVoice;
      setNotice("Saved. JARVIS will now use " + savedVoice.name + " (" + result.speechLanguage.toUpperCase() + ").");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function testSelectedVoice() {
    if (testingVoice) {
      stopSpeaking();
      setTestingVoice(false);
      return;
    }
    setTestingVoice(true);
    setNotice("");
    setError("");
    prepareSpeechPlayback();
    const sampleText = speechLanguage === "hi"
      ? "नमस्ते सर। मैं जार्विस हूँ, और यह आपकी चुनी हुई ElevenLabs आवाज़ का लाइव परीक्षण है।"
      : speechLanguage === "kn"
        ? "ನಮಸ್ಕಾರ ಸರ್. ನಾನು ಜಾರ್ವಿಸ್, ಇದು ನಿಮ್ಮ ಆಯ್ಕೆಮಾಡಿದ ElevenLabs ಧ್ವನಿಯ ಲೈವ್ ಪರೀಕ್ಷೆಯಾಗಿದೆ."
        : "Hello, sir. I am JARVIS, and this is a live test of your selected ElevenLabs voice.";
    try {
      await speakText(sampleText, speechLanguage, undefined, selectedVoice.id);
      setNotice("Backend ElevenLabs voice test succeeded using " + selectedVoice.name + ".");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The backend ElevenLabs voice test failed.");
    } finally {
      setTestingVoice(false);
    }
  }

  return (
    <div>
      <PageHeading eyebrow="PERSONAL PREFERENCES" title="Settings" description="Choose the exact English or Hindi ElevenLabs voice JARVIS should use." />
      {loading ? <div className="loading-row"><LoaderCircle className="spin" size={16} /> Loading settings...</div> :
        <form className="surface-card settings-form" onSubmit={save}>
          <h2 className="panel-heading"><Settings2 size={16} /> Regional preferences</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="settings-location">Default location</label>
              <input id="settings-location" value={location} onChange={event => setLocation(event.target.value)} placeholder="India" maxLength={150} />
            </div>
            <div className="field">
              <label htmlFor="settings-timezone">Timezone</label>
              <select id="settings-timezone" value={timezone} onChange={event => setTimezone(event.target.value)}>
                {timeZones.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="settings-unit">Temperature unit</label>
              <select id="settings-unit" value={unit} onChange={event => setUnit(event.target.value as "CELSIUS" | "FAHRENHEIT")}>
                <option value="CELSIUS">Celsius (°C)</option>
                <option value="FAHRENHEIT">Fahrenheit (°F)</option>
              </select>
            </div>
          </div>
          <div className="divider" />
          <h2 className="panel-heading"><Volume2 size={16} /> Voice &amp; language</h2>
          <div className="form-grid voice-preferences-grid">
            <div className="field">
              <label htmlFor="speech-language">Assistant language</label>
              <select id="speech-language" value={speechLanguage} onChange={event => setSpeechLanguage(event.target.value as SpeechLanguage)}>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="kn">Kannada</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="speech-voice">Selected ElevenLabs voice</label>
              <select id="speech-voice" value={selectedVoice.id} onChange={event => setSpeechVoiceId(event.target.value as SpeechVoiceId)}>
                {voiceChoiceList.map((voice) => (
                  <option key={voice.id} value={voice.id}>{voice.name} ({voice.label})</option>
                ))}
              </select>
              <div className="voice-choice-summary">
                <strong>{selectedVoice.name}</strong>
                <span className="meta-text">{selectedVoice.label} · ID: {selectedVoice.id}</span>
              </div>
            </div>
          </div>
          <div className="button-row voice-preview-row">
            <button className="button button-secondary" type="button" onClick={testSelectedVoice}>
              {testingVoice ? <Square size={15} /> : <Volume2 size={15} />}
              {testingVoice ? "Stop voice test" : "Test Voice"}
            </button>
            <span className="meta-text">Generates live speech through the backend ElevenLabs integration using {selectedVoice.name}.</span>
          </div>
          <div className="button-row">
            <button className="button button-primary" type="submit" disabled={saving}>
              {saving ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />} Save settings
            </button>
            {settings && <span className="meta-text">Account timezone: {settings.timezone}</span>}
          </div>
        </form>}
      {notice && <div className="status-message status-message-success feature-notice"><ShieldCheck size={15} /> {notice}</div>}
      {error && <div className="status-message status-message-error feature-error">{error}</div>}
      <div className="status-message settings-security-note">
        <ShieldCheck size={16} /><span>API keys remain on the backend. Only your language and selected voice are saved to your account.</span>
      </div>
    </div>
  );
}
