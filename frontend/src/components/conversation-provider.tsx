"use client";

import { createContext, useCallback, useContext, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/api-client";
import { chatReducer, type ChatMessage } from "@/lib/chat-reducer";
import type { AssistantReply, SpeechLanguage } from "@/types/api";

interface ConversationContextValue {
  messages: ChatMessage[];
  isSending: boolean;
  sendMessage(message: string, language?: SpeechLanguage): Promise<string | null>;
  clearConversation(): void;
}
const ConversationContext = createContext<ConversationContextValue | null>(null);
function makeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Date.now()) + "-" + Math.random().toString(36).slice(2);
}

export function ConversationProvider({ children }: { children: ReactNode }) {
  const [messages, dispatch] = useReducer(chatReducer, []);
  const [isSending, setIsSending] = useState(false);
  const sendingRef = useRef(false);
  const clearConversation = useCallback(() => dispatch({ type: "clear" }), []);

  const sendMessage = useCallback(async (rawMessage: string, language: SpeechLanguage = "en"): Promise<string | null> => {
    const message = rawMessage.trim();
    if (!message || sendingRef.current) return null;

    const isEnglishGreeting = language === "en" && /^(?:hi|hello|hey)(?:\s+jarvis)?[.!?]*$/i.test(message);
    const isHindiGreeting = language === "hi" && /^(?:नमस्ते|नमस्कार|हाय|हैलो)(?:\s+जार्विस)?[।.!?]*$/u.test(message);
    const isKannadaGreeting = language === "kn" && /^(?:ನಮಸ್ಕಾರ|ಹಲೋ|ಹಾಯ್)(?:\s+ಜಾರ್ವಿಸ್)?[.!?]*$/u.test(message);
    if (isEnglishGreeting || isHindiGreeting || isKannadaGreeting) {
      const instantReply = isHindiGreeting
        ? "नमस्ते सर। बताइए, मैं आपकी क्या मदद कर सकता हूँ?"
        : isKannadaGreeting
          ? "ನಮಸ್ಕಾರ ಸರ್. ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?"
          : "Hello, sir. How can I help you?";
      dispatch({ type: "add", message: { id: makeId(), role: "user", text: message, createdAt: Date.now() } });
      dispatch({ type: "add", message: { id: makeId(), role: "assistant", text: instantReply, createdAt: Date.now() } });
      return instantReply;
    }

    sendingRef.current = true;
    const history = messages.slice(-10).map((item) => ({
      role: item.role,
      content: item.text.slice(0, 2000)
    }));
    dispatch({ type: "add", message: { id: makeId(), role: "user", text: message, createdAt: Date.now() } });
    setIsSending(true);
    try {
      const reply = await apiFetch<AssistantReply>("/api/v1/assistant/chat", {
        method: "POST", body: JSON.stringify({ message, history, language })
      });
      dispatch({
        type: "add",
        message: { id: makeId(), role: "assistant", text: reply.answer, createdAt: Date.now(), sources: reply.sources ?? [] }
      });
      return reply.answer;
    } catch (error) {
      const errorText = error instanceof Error ? error.message : "JARVIS could not complete that request.";
      dispatch({
        type: "add",
        message: { id: makeId(), role: "assistant", text: errorText, createdAt: Date.now() }
      });
      // Do not send a network/authentication error to the TTS service as if it
      // were an assistant answer.
      return null;
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  }, [messages]);

  const value = useMemo(() => ({ messages, isSending, sendMessage, clearConversation }),
    [messages, isSending, sendMessage, clearConversation]);
  return <ConversationContext.Provider value={value}>{children}</ConversationContext.Provider>;
}

export function useConversation(): ConversationContextValue {
  const value = useContext(ConversationContext);
  if (!value) throw new Error("useConversation must be used inside ConversationProvider.");
  return value;
}
