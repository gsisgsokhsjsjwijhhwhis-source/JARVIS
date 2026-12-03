import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <main className="auth-loading">
      <section className="state-card">
        <h1>Page not found</h1>
        <p>This JARVIS page does not exist.</p>
        <Link className="button button-primary" href="/dashboard"><ArrowLeft size={15} /> Return to dashboard</Link>
      </section>
    </main>
  );
}
