import { describe, expect, it } from "vitest";
import { createContentSecurityPolicy } from "../src/proxy";

describe("nonce-based production Content Security Policy", () => {
  it("uses a fresh nonce and strict-dynamic for Next.js scripts", () => {
    const csp = createContentSecurityPolicy("test-nonce", false);
    expect(csp).toContain("script-src 'self' 'nonce-test-nonce' 'strict-dynamic'");
    expect(csp).toContain("style-src 'self' 'nonce-test-nonce'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("keeps development-only eval permission out of production", () => {
    expect(createContentSecurityPolicy("test-nonce", false)).not.toContain("'unsafe-eval'");
  });
});
