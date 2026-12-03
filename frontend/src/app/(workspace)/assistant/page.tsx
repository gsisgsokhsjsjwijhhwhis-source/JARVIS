import type { Metadata } from "next";
import AssistantPanel from "@/components/assistant-panel";
export const metadata: Metadata = { title: "Assistant" };
export default function AssistantPage() { return <AssistantPanel />; }
