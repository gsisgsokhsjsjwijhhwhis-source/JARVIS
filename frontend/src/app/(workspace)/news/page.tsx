import type { Metadata } from "next";
import NewsPanel from "@/components/news-panel";
export const metadata: Metadata = { title: "News" };
export default function NewsPage() { return <NewsPanel />; }
