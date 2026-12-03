import { z } from "zod";

export const createOrUpdatePreferenceSchema = z.object({
  value: z.unknown()
}).refine((input) => {
  if (input.value === null || input.value === undefined) return false;
  try { return JSON.stringify(input.value).length <= 4096; }
  catch { return false; }
}, "Preference value must be JSON-serializable, non-null and at most 4 KB.");

export const preferenceKeySchema = z.string().regex(/^[a-zA-Z0-9_.-]{1,80}$/);
