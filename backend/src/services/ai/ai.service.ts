import { AppError } from "../../utils/app-error.js";
import { OpenAiCompatibleProvider } from "../../providers/ai/openai-compatible.provider.js";
import type { AiMessage } from "../../providers/ai/ai-provider.interface.js";

const provider = new OpenAiCompatibleProvider();
const systemPrompt = [
  "You are JARVIS, a concise personal intelligence assistant.",
  "Your identity is JARVIS. Only state your name or introduce yourself when the user directly asks who you are or asks your name.",
  "For a greeting, reply briefly and naturally, such as Hello, sir. How can I help? Do not repeat your identity in routine answers.",
  "For a question, answer the question directly. Never begin with 'Yes sir, I am JARVIS' or a repeated introduction.",
  "Remember and use recent conversation messages supplied to you. Do not claim to remember conversations outside the supplied context.",
  "Be clear, factual and calm. State uncertainty.",
  "Never invent current weather, news, market prices, dates or sources.",
  "Only use live information when it is supplied by a verified backend provider.",
  "For stock questions, identify whether the quote is delayed or a previous close, explain source and risks, and never guarantee movements or issue personalized buy/sell orders.",
  "You cannot trade, access a user's computer, inspect local files or access private browser data.",
  "Do not claim to have saved a memory or reminder unless the backend confirms it."
].join(" ");

export async function answerWithAi(
  message: string,
  history: Array<{ role: "user" | "assistant"; content: string }> = [],
  language: "en" | "hi" | "kn" = "en"
): Promise<string> {
  if (!message.trim() || message.length > 4000) {
    throw new AppError(400, "ASSISTANT_MESSAGE_INVALID", "Enter a message between 1 and 4,000 characters.");
  }
  const languageInstruction = language === "hi"
    ? "Respond in natural, conversational Hindi using Devanagari. If the user writes or speaks in another language, preserve the original meaning and respond in Hindi. Keep product names, people names, technical terms, ticker symbols and URLs unchanged where appropriate."
    : language === "kn"
      ? "Respond in natural, conversational Kannada using Kannada script (ಕನ್ನಡ). If the user writes or speaks in another language, preserve the original meaning and respond in Kannada. Keep product names, people names, technical terms, ticker symbols and URLs unchanged where appropriate."
      : "Respond in natural, conversational English. If the user writes or speaks in Hindi or Kannada, preserve the original meaning and respond in English. Keep product names, people names, technical terms, ticker symbols and URLs unchanged where appropriate.";
  const voiceInstruction = "This is a live voice assistant. Give the direct answer in 1 to 3 short sentences, ideally under 45 words, unless the user asks for detail.";
  const messages: AiMessage[] = [
    { role: "system", content: systemPrompt + " " + languageInstruction + " " + voiceInstruction },
    ...history.slice(-10).map((item) => ({
      role: item.role,
      content: item.content.slice(0, 2000)
    })),
    { role: "user", content: message }
  ];
  return provider.generateReply(messages);
}

