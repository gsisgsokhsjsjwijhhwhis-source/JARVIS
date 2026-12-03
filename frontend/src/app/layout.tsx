import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";
import "./features.css";
import "./blue-theme.css";

export const metadata: Metadata = {
  title: { default: "JARVIS", template: "%s · JARVIS" },
  description: "Your personal AI intelligence assistant.",
  applicationName: "JARVIS",
  robots: { index: false, follow: false }
};
export const viewport: Viewport = {
  themeColor: "#030914", colorScheme: "dark", width: "device-width", initialScale: 1
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // The proxy creates a fresh CSP nonce per request. Next.js can only place
  // that nonce on framework/Flight scripts during request-time rendering.
  // A static shell would be built without the nonce and its scripts would be blocked.
  await connection();
  return <html lang="en"><body>{children}</body></html>;
}
