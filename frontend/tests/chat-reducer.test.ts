import { describe, expect, it } from "vitest";
import { chatReducer, type ChatMessage } from "../src/lib/chat-reducer";

describe("temporary chat reducer", () => {
  it("starts with an empty conversation", () => {
    expect(chatReducer([], { type: "clear" })).toEqual([]);
  });
  it("keeps messages in memory in order", () => {
    const first: ChatMessage = { id: "1", role: "user", text: "Hello", createdAt: 1 };
    const second: ChatMessage = { id: "2", role: "assistant", text: "Hi", createdAt: 2 };
    expect(chatReducer(chatReducer([], { type: "add", message: first }), { type: "add", message: second }))
      .toEqual([first, second]);
  });
  it("clears all messages on logout or explicit clear", () => {
    const message: ChatMessage = { id: "1", role: "user", text: "Temporary", createdAt: 1 };
    expect(chatReducer([message], { type: "clear" })).toEqual([]);
  });
  it("caps the in-memory conversation at sixty messages", () => {
    const messages: ChatMessage[] = Array.from({ length: 61 }, (_, index) => ({
      id: String(index), role: "user", text: "Message " + index, createdAt: index
    }));
    const result = messages.reduce<ChatMessage[]>(
      (state, message) => chatReducer(state, { type: "add", message }), []
    );
    expect(result).toHaveLength(60);
    expect(result[0]?.id).toBe("1");
  });
});
