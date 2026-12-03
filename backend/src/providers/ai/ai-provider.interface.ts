export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}
export interface AiProvider {
  generateReply(messages: AiMessage[]): Promise<string>;
}
