import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";

describe("JARVIS backend foundation", () => {
  const app = createApp();

  it("returns service metadata at the root", async () => {
    const response = await request(app).get("/");
    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("JARVIS Backend");
  });

  it("returns liveness status and a request id", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("ok");
    expect(response.headers["x-request-id"]).toBeTruthy();
  });

  it("does not expose the Express identifying header", async () => {
    const response = await request(app).get("/");
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("returns a controlled 404 for unknown endpoints", async () => {
    const response = await request(app).get("/not-an-endpoint");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("rejects an origin outside the CORS allowlist", async () => {
    const response = await request(app).get("/").set("Origin", "https://untrusted.example");
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("CORS_ORIGIN_DENIED");
  });

  it("rejects malformed JSON with a safe 400 response", async () => {
    const response = await request(app)
      .post("/api/v1/assistant/chat")
      .set("Content-Type", "application/json")
      .send("{bad-json");
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_JSON");
    expect(response.body.error).not.toHaveProperty("stack");
  });

  it("requires authentication before returning private memories", async () => {
    const response = await request(app).get("/api/v1/memories");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("requires authentication before returning private reminders", async () => {
    const response = await request(app).get("/api/v1/reminders");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("requires authentication before returning a CSRF token", async () => {
    const response = await request(app).get("/api/v1/auth/csrf");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("requires authentication before returning account information", async () => {
    const response = await request(app).get("/api/v1/auth/me");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("does not expose voice configuration to unauthenticated visitors", async () => {
    const response = await request(app).get("/api/v1/assistant/voice/status");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("requires authentication before generating assistant voice audio", async () => {
    const response = await request(app)
      .post("/api/v1/assistant/speech")
      .send({ text: "Hello, sir." });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });
});
