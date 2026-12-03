import type { Metadata } from "next";
import MarketsPanel from "@/components/markets-panel";
export const metadata: Metadata = { title: "Markets" };
export default function MarketsPage() { return <MarketsPanel />; }
