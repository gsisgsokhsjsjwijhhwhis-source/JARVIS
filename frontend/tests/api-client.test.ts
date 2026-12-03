import { describe, expect, it, vi } from "vitest";
import { assertInternalApiPath, ApiError, apiFetch } from "../src/lib/api-client";
import { safeExternalUrl } from "../src/lib/format";

describe("same-origin API path validation", () => {
  it("accepts a JARVIS API endpoint with query parameters", () => {
    expect(assertInternalApiPath("/api/v1/news?topic=India")).toBe("/api/v1/news?topic=India");
  });
  it("rejects absolute external URLs", () => {
    expect(() => assertInternalApiPath("https://attacker.example/collect")).toThrow(ApiError);
  });
  it("rejects protocol-relative URLs", () => {
    expect(() => assertInternalApiPath("//attacker.example/api/v1/auth/me")).toThrow(ApiError);
  });
  it("rejects non-versioned paths", () => {
    expect(() => assertInternalApiPath("/admin")).toThrow(ApiError);
  });
  it("fails with a clear timeout when the API never responds", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const pending = apiFetch("/api/v1/auth/me");
      const assertion = expect(pending).rejects.toMatchObject({ status: 504, code: "REQUEST_TIMEOUT" });
      await vi.advanceTimersByTimeAsync(15_000);
      await assertion;
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});

describe("external article links", () => {
  it("allows HTTPS publisher links", () => {
    expect(safeExternalUrl("https://news.example/article")).toBe("https://news.example/article");
  });
  it("rejects javascript and data URLs", () => {
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,hello")).toBeNull();
  });
});
