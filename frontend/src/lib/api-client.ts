import type { ApiEnvelope, ApiErrorEnvelope } from "@/types/api";

const API_PREFIX = "/api/v1";
const API_REQUEST_TIMEOUT_MS = 15_000;
const ASSISTANT_REQUEST_TIMEOUT_MS = 60_000;
const SPEECH_REQUEST_TIMEOUT_MS = 120_000;
let csrfToken: string | null = null;
let csrfRequest: Promise<string> | null = null;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status: number, code = "API_ERROR") {
    super(message); this.name = "ApiError"; this.status = status; this.code = code;
  }
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = API_REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const forwardAbort = () => controller.abort(init.signal?.reason);

  if (init.signal?.aborted) forwardAbort();
  else init.signal?.addEventListener("abort", forwardAbort, { once: true });

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) {
      throw new ApiError("JARVIS took too long to respond. Please retry the connection.", 504, "REQUEST_TIMEOUT");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    init.signal?.removeEventListener("abort", forwardAbort);
  }
}

export function assertInternalApiPath(path: string): string {
  if (typeof path !== "string" || !path.startsWith(API_PREFIX + "/") ||
      path.startsWith("//") || path.includes("\\") || /^[a-z][a-z0-9+.-]*:/i.test(path)) {
    throw new ApiError("Only same-origin JARVIS API paths are allowed.", 400, "INVALID_API_PATH");
  }
  const parsed = new URL(path, "https://jarvis.invalid");
  if (parsed.origin !== "https://jarvis.invalid" || !parsed.pathname.startsWith(API_PREFIX + "/")) {
    throw new ApiError("The API path is not allowed.", 400, "INVALID_API_PATH");
  }
  return parsed.pathname + parsed.search;
}

async function readCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken;
  if (!csrfRequest) {
    csrfRequest = (async () => {
      const response = await fetchWithTimeout(API_PREFIX + "/auth/csrf", {
        method: "GET", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new ApiError("Your session could not be verified. Sign in again.", response.status, "CSRF_TOKEN_UNAVAILABLE");
      const body = await response.json() as ApiEnvelope<{ csrfToken: string }>;
      if (!body.data || typeof body.data.csrfToken !== "string" || body.data.csrfToken.length < 20) {
        throw new ApiError("The server returned an invalid CSRF token.", 502, "CSRF_TOKEN_INVALID");
      }
      csrfToken = body.data.csrfToken;
      return csrfToken;
    })().finally(() => { csrfRequest = null; });
  }
  return csrfRequest;
}

export function clearCsrfToken(): void { csrfToken = null; csrfRequest = null; }

function apiErrorFromResponse(body: unknown, status: number): ApiError {
  const error = body as ApiErrorEnvelope;
  return new ApiError(
    error?.error?.message ?? error?.message ?? "The request could not be completed.",
    status,
    error?.error?.code ?? "API_ERROR"
  );
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const safePath = assertInternalApiPath(path);
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) headers.set("X-CSRF-Token", await readCsrfToken());
  if (init.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    const timeout = safePath === API_PREFIX + "/assistant/chat" ? ASSISTANT_REQUEST_TIMEOUT_MS : API_REQUEST_TIMEOUT_MS;
    response = await fetchWithTimeout(safePath, {
      ...init, method, headers, credentials: "same-origin", cache: "no-store", redirect: "follow"
    }, timeout);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("JARVIS could not reach the backend. Check that the services are running.", 503, "NETWORK_ERROR");
  }
  if (response.status === 204) return undefined as T;

  let body: ApiEnvelope<T> | ApiErrorEnvelope;
  try { body = await response.json() as ApiEnvelope<T> | ApiErrorEnvelope; }
  catch { throw new ApiError("The backend returned an unreadable response.", 502, "INVALID_RESPONSE"); }

  if (!response.ok) {
    if (response.status === 401) clearCsrfToken();
    throw apiErrorFromResponse(body, response.status);
  }
  if (!body || typeof body !== "object" || !("data" in body)) {
    throw new ApiError("The backend response did not match the expected format.", 502, "INVALID_RESPONSE");
  }
  return (body as ApiEnvelope<T>).data;
}

export async function apiFetchBlob(path: string, init: RequestInit = {}, timeoutMs = SPEECH_REQUEST_TIMEOUT_MS): Promise<Blob> {
  const safePath = assertInternalApiPath(path);
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "audio/mpeg, audio/wav, application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) headers.set("X-CSRF-Token", await readCsrfToken());
  if (init.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetchWithTimeout(safePath, {
      ...init, method, headers, credentials: "same-origin", cache: "no-store", redirect: "follow"
    }, timeoutMs);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("JARVIS could not reach the voice service. Please retry.", 503, "VOICE_NETWORK_ERROR");
  }

  if (!response.ok) {
    let body: unknown = null;
    try { body = await response.json(); } catch { /* The server may return a non-JSON error. */ }
    if (response.status === 401) clearCsrfToken();
    throw apiErrorFromResponse(body, response.status);
  }

  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("audio/wav") && !contentType.includes("audio/mpeg")) {
    throw new ApiError("The voice service returned an unexpected audio format.", 502, "VOICE_FORMAT_INVALID");
  }
  const blob = await response.blob();
  if (!blob.size) throw new ApiError("The voice service returned empty audio.", 502, "VOICE_AUDIO_EMPTY");
  return blob;
}


export async function apiFetchAudioStream(path: string, init: RequestInit = {}, timeoutMs = SPEECH_REQUEST_TIMEOUT_MS): Promise<ReadableStream<Uint8Array>> {
  const safePath = assertInternalApiPath(path);
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "audio/mpeg, audio/wav, application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) headers.set("X-CSRF-Token", await readCsrfToken());
  if (init.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetchWithTimeout(safePath, {
      ...init, method, headers, credentials: "same-origin", cache: "no-store", redirect: "follow"
    }, timeoutMs);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("JARVIS could not reach the voice service. Please retry.", 503, "VOICE_NETWORK_ERROR");
  }

  if (!response.ok) {
    let body: unknown = null;
    try { body = await response.json(); } catch { /* The server may return a non-JSON error. */ }
    if (response.status === 401) clearCsrfToken();
    throw apiErrorFromResponse(body, response.status);
  }

  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("audio/mpeg") && !contentType.includes("audio/wav")) {
    throw new ApiError("The voice service returned an unexpected audio format.", 502, "VOICE_FORMAT_INVALID");
  }
  if (!response.body) throw new ApiError("The voice service returned no audio stream.", 502, "VOICE_STREAM_EMPTY");
  return response.body;
}
