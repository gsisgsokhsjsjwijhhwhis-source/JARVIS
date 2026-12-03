import { z } from "zod";
import { SUPPORTED_SPEECH_VOICE_IDS } from "../services/settings/settings.service.js";

function validTimeZone(value: string): boolean {
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }); return true; }
  catch { return false; }
}

export const speechVoiceIdSchema = z.enum(SUPPORTED_SPEECH_VOICE_IDS);

export const updateSettingsSchema = z.object({
  timezone: z.string().max(64).refine(validTimeZone).optional(),
  preferredLocation: z.string().trim().max(150).nullable().optional(),
  temperatureUnit: z.enum(["CELSIUS", "FAHRENHEIT"]).optional(),
  voiceEnabled: z.boolean().optional(),
  speechLanguage: z.enum(["en", "hi", "kn"]).optional(),
  speechVoiceId: speechVoiceIdSchema.optional()
}).refine((value) => Object.keys(value).length > 0);
