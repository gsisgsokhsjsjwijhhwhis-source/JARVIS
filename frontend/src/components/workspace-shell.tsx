"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, LoaderCircle, RefreshCw } from "lucide-react";
import { getCurrentUser, signOut } from "@/lib/auth";
import { clearCsrfToken } from "@/lib/api-client";
import { useConversation } from "@/components/conversation-provider";
import Sidebar from "@/components/sidebar";
import type { User } from "@/types/api";

export default function WorkspaceShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { clearConversation } = useConversation();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [authError, setAuthError] = useState("");

  async function checkSession() {
    setChecking(true);
    setAuthError("");
    try {
      setUser(await getCurrentUser());
    } catch (error) {
      setUser(null);
      if (typeof error === "object" && error !== null && "status" in error && error.status === 401) {
        clearConversation();
        router.replace("/login");
        return;
      }
      setAuthError(error instanceof Error ? error.message : "Could not verify your session.");
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => { void checkSession(); }, []);

  async function handleLogout() {
    try { await signOut(); }
    catch { clearCsrfToken(); }
    finally {
      clearConversation();
      router.replace("/login");
      router.refresh();
    }
  }

  if (checking) {
    return <main className="auth-loading" role="status"><LoaderCircle className="spin" size={24} /><span>Checking your JARVIS session...</span></main>;
  }
  if (authError) {
    return (
      <main className="auth-loading">
        <div className="state-card">
          <AlertCircle size={24} /><h1>Could not connect</h1><p>{authError}</p>
          <button className="button button-primary" onClick={() => void checkSession()}><RefreshCw size={16} /> Retry connection</button>
        </div>
      </main>
    );
  }
  if (!user) return null;

  return (
    <div className="workspace-shell">
      <Sidebar user={user} onLogout={handleLogout} />
      <main className="workspace-main">
        <header className="workspace-topbar">
          <div className="topbar-brand"><span className="topbar-mark" /> JARVIS</div>
          <div className="topbar-status"><span className="status-dot" /> Personal workspace</div>
        </header>
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}
