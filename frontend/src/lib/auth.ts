import { apiFetch, clearCsrfToken } from "@/lib/api-client";
import type { User } from "@/types/api";
export function getCurrentUser(): Promise<User> { return apiFetch<User>("/api/v1/auth/me"); }
export async function signOut(): Promise<void> {
  try { await apiFetch<void>("/api/v1/auth/logout", { method: "POST" }); }
  finally { clearCsrfToken(); }
}
