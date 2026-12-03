"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Activity, Brain, CalendarDays, ChartLine, LayoutDashboard,
  LogOut, Menu, MessageSquare, Newspaper, Plus, Settings, X
} from "lucide-react";
import { initials } from "@/lib/format";
import type { User } from "@/types/api";
import { useConversation } from "@/components/conversation-provider";

const items = [
  { href: "/chat", label: "Text with JARVIS", icon: MessageSquare },
  { href: "/assistant", label: "Speak Live JARVIS", icon: Activity },
  { href: "/news", label: "News", icon: Newspaper },
  { href: "/markets", label: "Markets", icon: ChartLine },
  { href: "/reminders", label: "Reminders", icon: CalendarDays },
  { href: "/memories", label: "Memories", icon: Brain },
  { href: "/settings", label: "Settings", icon: Settings }
];

export default function Sidebar({ user, onLogout }: { user: User; onLogout: () => void }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { clearConversation } = useConversation();

  return (
    <>
      <button className="mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={21} /></button>
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={"sidebar" + (mobileOpen ? " sidebar-open" : "")}>
        <div className="brand-row">
          <Link href="/dashboard" className="brand-home-link" aria-label="JARVIS overview">
            <div className="brand-mark"><Activity size={19} /></div>
            <div><div className="brand-name">JARVIS</div><div className="brand-caption">Personal intelligence</div></div>
          </Link>
          <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} /></button>
        </div>
        <Link className="new-chat-button" href="/chat" onClick={() => { clearConversation(); setMobileOpen(false); }}><Plus size={17} /> New chat</Link>
        <div className="nav-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {items.map(item => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                className={"nav-item" + (active ? " nav-item-active" : "")}
                onClick={() => setMobileOpen(false)}>
                <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-spacer" />
        <div className="account-card">
          <div className="account-avatar">
            {user.avatarUrl && user.avatarUrl.startsWith("https://")
              ? <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
              : initials(user.displayName)}
          </div>
          <div className="account-details"><strong>{user.displayName || "JARVIS user"}</strong><span>{user.email}</span></div>
          <button className="icon-button logout-button" onClick={onLogout} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
        </div>
        <div className="sidebar-footnote">Your data stays under your control.</div>
      </aside>
    </>
  );
}
