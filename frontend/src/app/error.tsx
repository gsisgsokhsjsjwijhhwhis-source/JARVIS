"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("JARVIS UI error:", error); }, [error]);
  return (
    <main className="auth-loading">
      <section className="state-card" role="alert">
        <AlertTriangle size={24} />
        <h1>Something went wrong</h1>
        <p>JARVIS could not display this page. Your session and saved account data have not been deleted.</p>
        <button className="button button-primary" onClick={reset}><RefreshCw size={15} /> Try again</button>
      </section>
    </main>
  );
}
