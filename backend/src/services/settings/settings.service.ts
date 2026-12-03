import { getPrismaClient } from "../../database/prisma.js";
import { AppError } from "../../utils/app-error.js";

const VOICE_PREFERENCE_KEY = "assistant.voice";
const VOICE_BY_LANGUAGE = {
  en: "cymHWdiF8WjUCg6vvFxx",
  hi: "P1bg08DkjqiVEzOn76yG",
  kn: "6WwXjDDEMyNmFG95zycZ"
} as const;

export const SUPPORTED_SPEECH_VOICES = {
  cymHWdiF8WjUCg6vvFxx: {
    id: "cymHWdiF8WjUCg6vvFxx",
    name: "Vane - Rugged and gravelly",
    shortName: "Vane",
    language: "en"
  },
  "6WwXjDDEMyNmFG95zycZ": {
    id: "6WwXjDDEMyNmFG95zycZ",
    name: "Eldrin - Clear and Balanced",
    shortName: "Eldrin",
    language: "en"
  },
  P1bg08DkjqiVEzOn76yG: {
    id: "P1bg08DkjqiVEzOn76yG",
    name: "Viraj - Rich and Soft",
    shortName: "Viraj",
    language: "hi"
  }
} as const;

export type SpeechLanguage = "en" | "hi" | "kn";
export type SpeechVoiceId = keyof typeof SUPPORTED_SPEECH_VOICES;
export const SUPPORTED_SPEECH_VOICE_IDS = Object.keys(SUPPORTED_SPEECH_VOICES) as [SpeechVoiceId, ...SpeechVoiceId[]];
export type VoicePreferences = { speechLanguage: SpeechLanguage; speechVoiceId: SpeechVoiceId };

export function isSupportedSpeechVoiceId(value: unknown): value is SpeechVoiceId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SUPPORTED_SPEECH_VOICES, value);
}

export function getSpeechVoiceLabel(voiceId: string): string {
  return isSupportedSpeechVoiceId(voiceId) ? SUPPORTED_SPEECH_VOICES[voiceId].name : voiceId;
}

export function readVoicePreferences(value: unknown): VoicePreferences {
  const stored = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const speechLanguage: SpeechLanguage = stored.speechLanguage === "hi"
    ? "hi"
    : stored.speechLanguage === "kn"
      ? "kn"
      : "en";
  const speechVoiceId: SpeechVoiceId = isSupportedSpeechVoiceId(stored.speechVoiceId)
    ? stored.speechVoiceId
    : VOICE_BY_LANGUAGE[speechLanguage];
  return { speechLanguage, speechVoiceId };
}

type SettingsInput = {
  timezone?: string | undefined;
  preferredLocation?: string | null | undefined;
  temperatureUnit?: "CELSIUS" | "FAHRENHEIT" | undefined;
  voiceEnabled?: boolean | undefined;
  speechLanguage?: SpeechLanguage | undefined;
  speechVoiceId?: string | undefined;
};

export async function getSettings(userId: string) {
  const prisma = getPrismaClient();
  const [user, settings, preference] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } }),
    prisma.settings.upsert({ where: { userId }, create: { userId }, update: {} }),
    prisma.preference.findUnique({
      where: { userId_key: { userId, key: VOICE_PREFERENCE_KEY } },
      select: { value: true }
    })
  ]);
  const voicePreferences = readVoicePreferences(preference?.value);
  const savedLocation = settings.preferredLocation?.trim() ?? "";
  const preferredLocation = !savedLocation || /^(?:bengaluru|bangalore),\s*india$/i.test(savedLocation)
    ? "India"
    : savedLocation;
  return { ...settings, preferredLocation, timezone: user.timezone, ...voicePreferences };
}

export async function updateSettings(userId: string, input: SettingsInput) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    if (input.timezone !== undefined) {
      await tx.user.update({ where: { id: userId }, data: { timezone: input.timezone } });
    }

    const settings = await tx.settings.upsert({
      where: { userId },
      create: {
        userId,
        preferredLocation: input.preferredLocation ?? "India",
        temperatureUnit: input.temperatureUnit ?? "CELSIUS",
        voiceEnabled: input.voiceEnabled ?? true
      },
      update: {
        ...(input.preferredLocation !== undefined ? { preferredLocation: input.preferredLocation ?? "India" } : {}),
        ...(input.temperatureUnit !== undefined ? { temperatureUnit: input.temperatureUnit } : {}),
        ...(input.voiceEnabled !== undefined ? { voiceEnabled: input.voiceEnabled } : {})
      }
    });

    const currentPreference = await tx.preference.findUnique({
      where: { userId_key: { userId, key: VOICE_PREFERENCE_KEY } },
      select: { value: true }
    });
    const currentVoicePreferences = readVoicePreferences(currentPreference?.value);
    const hasStoredVoice = Boolean(
      currentPreference?.value &&
      typeof currentPreference.value === "object" &&
      !Array.isArray(currentPreference.value) &&
      isSupportedSpeechVoiceId((currentPreference.value as Record<string, unknown>).speechVoiceId)
    );
    if (input.speechVoiceId !== undefined && !isSupportedSpeechVoiceId(input.speechVoiceId)) {
      throw new AppError(400, "INVALID_VOICE_ID", "The selected ElevenLabs voice ID is not supported.");
    }
    const nextLanguage: SpeechLanguage = input.speechLanguage ?? currentVoicePreferences.speechLanguage;
    const nextVoiceId: SpeechVoiceId = input.speechVoiceId !== undefined
      ? input.speechVoiceId
      : hasStoredVoice
        ? currentVoicePreferences.speechVoiceId
        : VOICE_BY_LANGUAGE[nextLanguage];
    const nextVoicePreferences: VoicePreferences = {
      speechLanguage: nextLanguage,
      speechVoiceId: nextVoiceId
    };
    await tx.preference.upsert({
      where: { userId_key: { userId, key: VOICE_PREFERENCE_KEY } },
      create: { userId, key: VOICE_PREFERENCE_KEY, value: nextVoicePreferences },
      update: { value: nextVoicePreferences }
    });

    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } });
    return { ...settings, timezone: user.timezone, ...nextVoicePreferences };
  });
}
