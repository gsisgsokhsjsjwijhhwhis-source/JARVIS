import type { Metadata } from "next";
import MemoriesPanel from "@/components/memories-panel";
export const metadata: Metadata = { title: "Memories" };
export default function MemoriesPage() { return <MemoriesPanel />; }
