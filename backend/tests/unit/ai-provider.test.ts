import { describe, expect, it } from "vitest";
import { OpenAiCompatibleProvider } from "../../src/providers/ai/openai-compatible.provider.js";

describe("AI provider configuration", () => {
  it("fails clearly when no AI provider is configured", async () => {
    const provider = new OpenAiCompatibleProvider();
    await expect(provider.generateReply([{ role: "user", content: "Hello" }]))
      .rejects.toMatchObject({ code: "AI_NOT_CONFIGURED", statusCode: 503 });
  });
});
