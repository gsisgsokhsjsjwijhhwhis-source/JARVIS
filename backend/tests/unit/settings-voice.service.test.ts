import { beforeEach, describe, expect, it, vi } from "vitest";

type StoredPref = { userId: string; key: string; value: unknown };
type StoredSettings = {
  id: string;
  userId: string;
  preferredLocation: string | null;
  temperatureUnit: "CELSIUS" | "FAHRENHEIT";
  voiceEnabled: boolean;
};

const preferencesStore = new Map<string, StoredPref>();
const settingsStore = new Map<string, StoredSettings>();
const usersStore = new Map<string, { timezone: string }>();

const mockPrisma = {
  user: {
    findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => {
      return usersStore.get(where.id) ?? { timezone: "Asia/Kolkata" };
    }),
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: { timezone: string } }) => {
      const current = usersStore.get(where.id) ?? { timezone: "Asia/Kolkata" };
      const updated = { ...current, ...data };
      usersStore.set(where.id, updated);
      return updated;
    })
  },
  settings: {
    upsert: vi.fn(async ({ where, create, update }: {
      where: { userId: string };
      create: Partial<StoredSettings> & { userId: string };
      update: Partial<StoredSettings>;
    }) => {
      const existing = settingsStore.get(where.userId);
      if (existing) {
        const next = { ...existing, ...update };
        settingsStore.set(where.userId, next);
        return next;
      }
      const created: StoredSettings = {
        id: "settings-" + where.userId,
        userId: where.userId,
        preferredLocation: create.preferredLocation ?? null,
        temperatureUnit: create.temperatureUnit ?? "CELSIUS",
        voiceEnabled: create.voiceEnabled ?? true
      };
      settingsStore.set(where.userId, created);
      return created;
    })
  },
  preference: {
    findUnique: vi.fn(async ({ where }: { where: { userId_key: { userId: string; key: string } } }) => {
      const entry = preferencesStore.get(where.userId_key.userId + ":" + where.userId_key.key);
      return entry ? { value: entry.value } : null;
    }),
    upsert: vi.fn(async ({ where, create, update }: {
      where: { userId_key: { userId: string; key: string } };
      create: StoredPref;
      update: { value: unknown };
    }) => {
      const mapKey = where.userId_key.userId + ":" + where.userId_key.key;
      const existing = preferencesStore.get(mapKey);
      const next: StoredPref = existing
        ? { ...existing, value: update.value }
        : { userId: create.userId, key: create.key, value: create.value };
      preferencesStore.set(mapKey, next);
      return next;
    })
  },
  $transaction: vi.fn(async <T>(fn: (tx: typeof mockPrisma) => Promise<T>) => fn(mockPrisma))
};

vi.mock("../../src/database/prisma.js", () => ({
  getPrismaClient: () => mockPrisma
}));

const { getSettings, updateSettings, readVoicePreferences } = await import(
  "../../src/services/settings/settings.service.js"
);
const { updateSettingsSchema } = await import("../../src/validators/settings.schema.js");

beforeEach(() => {
  preferencesStore.clear();
  settingsStore.clear();
  usersStore.clear();
  usersStore.set("user-a", { timezone: "Asia/Kolkata" });
  usersStore.set("user-b", { timezone: "Asia/Kolkata" });
});

describe("Settings voice selection and persistence", () => {
  it("persists and retrieves the exact selected English voice ID across sessions", async () => {
    const saved = await updateSettings("user-a", {
      speechLanguage: "en",
      speechVoiceId: "6WwXjDDEMyNmFG95zycZ"
    });
    expect(saved.speechLanguage).toBe("en");
    expect(saved.speechVoiceId).toBe("6WwXjDDEMyNmFG95zycZ");

    const reloaded = await getSettings("user-a");
    expect(reloaded.speechLanguage).toBe("en");
    expect(reloaded.speechVoiceId).toBe("6WwXjDDEMyNmFG95zycZ");
  });

  it("persists and retrieves the selected Hindi voice ID", async () => {
    const saved = await updateSettings("user-a", {
      speechLanguage: "hi",
      speechVoiceId: "P1bg08DkjqiVEzOn76yG"
    });
    expect(saved.speechLanguage).toBe("hi");
    expect(saved.speechVoiceId).toBe("P1bg08DkjqiVEzOn76yG");

    const reloaded = await getSettings("user-a");
    expect(reloaded.speechLanguage).toBe("hi");
    expect(reloaded.speechVoiceId).toBe("P1bg08DkjqiVEzOn76yG");
  });

  it("persists and retrieves the selected Kannada language preference independently of voice ID", async () => {
    const saved = await updateSettings("user-a", {
      speechLanguage: "kn",
      speechVoiceId: "6WwXjDDEMyNmFG95zycZ"
    });
    expect(saved.speechLanguage).toBe("kn");
    expect(saved.speechVoiceId).toBe("6WwXjDDEMyNmFG95zycZ");

    const reloaded = await getSettings("user-a");
    expect(reloaded.speechLanguage).toBe("kn");
    expect(reloaded.speechVoiceId).toBe("6WwXjDDEMyNmFG95zycZ");
  });

  it("does not overwrite a manually selected voice when only language or other settings change", async () => {
    await updateSettings("user-a", {
      speechLanguage: "en",
      speechVoiceId: "6WwXjDDEMyNmFG95zycZ"
    });

    const afterLangChange = await updateSettings("user-a", {
      speechLanguage: "hi"
    });
    expect(afterLangChange.speechLanguage).toBe("hi");
    expect(afterLangChange.speechVoiceId).toBe("6WwXjDDEMyNmFG95zycZ");

    const afterTimezoneChange = await updateSettings("user-a", {
      timezone: "Europe/London"
    });
    expect(afterTimezoneChange.speechVoiceId).toBe("6WwXjDDEMyNmFG95zycZ");
  });

  it("keeps every user's voice preferences independent", async () => {
    await updateSettings("user-a", {
      speechLanguage: "hi",
      speechVoiceId: "P1bg08DkjqiVEzOn76yG"
    });
    await updateSettings("user-b", {
      speechLanguage: "en",
      speechVoiceId: "cymHWdiF8WjUCg6vvFxx"
    });

    const userASettings = await getSettings("user-a");
    const userBSettings = await getSettings("user-b");
    expect(userASettings.speechVoiceId).toBe("P1bg08DkjqiVEzOn76yG");
    expect(userASettings.speechLanguage).toBe("hi");
    expect(userBSettings.speechVoiceId).toBe("cymHWdiF8WjUCg6vvFxx");
    expect(userBSettings.speechLanguage).toBe("en");
  });

  it("rejects unsupported voice IDs in schema validation and service", async () => {
    expect(() => updateSettingsSchema.parse({ speechVoiceId: "not-a-supported-voice" })).toThrow();
    await expect(
      updateSettings("user-a", { speechVoiceId: "not-a-supported-voice" })
    ).rejects.toMatchObject({ code: "INVALID_VOICE_ID", statusCode: 400 });
  });

  it("falls back to language default only when stored voiceId is missing or invalid", () => {
    expect(readVoicePreferences({ speechLanguage: "hi" })).toEqual({
      speechLanguage: "hi",
      speechVoiceId: "P1bg08DkjqiVEzOn76yG"
    });
    expect(readVoicePreferences({ speechLanguage: "en", speechVoiceId: "6WwXjDDEMyNmFG95zycZ" })).toEqual({
      speechLanguage: "en",
      speechVoiceId: "6WwXjDDEMyNmFG95zycZ"
    });
  });
});
