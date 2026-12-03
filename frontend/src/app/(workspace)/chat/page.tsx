import type { Metadata } from "next";
import TextChatPanel from "@/components/text-chat-panel";
export const metadata: Metadata = { title: "Text with JARVIS" };
export default function TextChatPage() { return <TextChatPanel />; }
