export type ChatRole = "user" | "assistant";
export interface ChatMessage {
  id: string; role: ChatRole; text: string; createdAt: number;
  sources?: Array<{ label: string; url?: string; retrievedAt?: string }>;
}
export type ChatAction = { type: "add"; message: ChatMessage } | { type: "clear" };
export function chatReducer(state: ChatMessage[], action: ChatAction): ChatMessage[] {
  if (action.type === "clear") return [];
  if (action.type === "add") return [...state, action.message].slice(-60);
  return state;
}
