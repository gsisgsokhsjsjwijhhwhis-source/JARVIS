import Link from "next/link";
import { Activity, ArrowRight, ShieldCheck } from "lucide-react";

export default function LoginPanel() {
  return (
    <main className="login-screen">
      <section className="login-card">
        <div className="brand-mark brand-mark-large"><Activity size={25} /></div>
        <div className="login-kicker">PERSONAL INTELLIGENCE</div>
        <h1>Meet <span>JARVIS</span></h1>
        <p className="login-intro">A quieter workspace for the information, reminders and ideas that matter to you.</p>
        <a href="/api/v1/auth/google" className="google-login-button">
          <span className="google-g" aria-hidden="true">G</span> Continue with Google <ArrowRight size={17} />
        </a>
        <div className="login-security-note"><ShieldCheck size={16} /><span>Google is used for sign-in identity only. JARVIS does not request Gmail or Drive access.</span></div>
        <div className="login-footer"><Link href="/login">Secure sign-in</Link><span>·</span><span>JARVIS personal workspace</span></div>
      </section>
      <div className="login-glow" aria-hidden="true" />
    </main>
  );
}
