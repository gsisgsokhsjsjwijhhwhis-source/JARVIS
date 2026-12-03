import { getPrismaClient } from "../../database/prisma.js";
import { AppError } from "../../utils/app-error.js";

export async function listPreferences(userId: string) {
  return getPrismaClient().preference.findMany({
    where: { userId },
    orderBy: { key: "asc" },
    take: 100
  });
}
export async function setPreference(userId: string, key: string, value: unknown) {
  let safeValue: unknown;
  try { safeValue = JSON.parse(JSON.stringify(value)); }
  catch { throw new AppError(400, "PREFERENCE_INVALID", "The preference value is not valid JSON."); }
  if (safeValue === null || safeValue === undefined) {
    throw new AppError(400, "PREFERENCE_INVALID", "The preference value cannot be null.");
  }
  return getPrismaClient().preference.upsert({
    where: { userId_key: { userId, key } },
    create: { userId, key, value: safeValue as never },
    update: { value: safeValue as never }
  });
}
export async function deletePreference(userId: string, key: string): Promise<void> {
  const result = await getPrismaClient().preference.deleteMany({ where: { userId, key } });
  if (result.count !== 1) throw new AppError(404, "PREFERENCE_NOT_FOUND", "The preference was not found.");
}
