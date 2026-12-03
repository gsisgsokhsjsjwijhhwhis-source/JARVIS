import type { Metadata } from "next";
import RemindersPanel from "@/components/reminders-panel";
export const metadata: Metadata = { title: "Reminders" };
export default function RemindersPage() { return <RemindersPanel />; }
