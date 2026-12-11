"use client";

import {
  Activity,
  BarChart3,
  Code2,
  Inbox,
  LayoutDashboard,
  Loader2,
  Menu,
  PlugZap,
  ShieldCheck,
  TerminalSquare,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useApp } from "@/lib/app-context";

const NAV = [
  { href: "/", label: "Console", icon: LayoutDashboard },
  { href: "/approvals", label: "Approvals", icon: ShieldCheck, badge: true },
  { href: "/tickets", label: "Tickets", icon: Inbox },
  { href: "/runs", label: "Agent runs", icon: Activity },
];
const LEARN = [
  { href: "/evals", label: "Evaluation", icon: BarChart3 },
  { href: "/tools", label: "MCP tools", icon: PlugZap },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

function ApiBanner() {
  const { apiState, retryConnection } = useApp();
  if (apiState === "online" || apiState === "checking") return null;
  if (apiState === "waking")
    return (
      <div className="banner warn" role="status">
        <Loader2 size={18} className="spin" aria-hidden />
        <span>
          Waking up the demo API. It runs on a free instance that sleeps when idle, so the first
          request can take up to a minute.
        </span>
      </div>
    );
  return (
    <div className="banner bad" role="alert">
      <span className="grow">Can&apos;t reach the OpsPilot API right now.</span>
      <button className="btn btn-sm" onClick={retryConnection}>
        Retry
      </button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { stats, health, apiState } = useApp();
  const [open, setOpen] = useState(false);
  const pending = stats?.pending_approvals ?? 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const link = (item: (typeof NAV)[number]) => {
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        className="nav-link"
        aria-current={isActive(path, item.href) ? "page" : undefined}
        onClick={() => setOpen(false)}
      >
        <Icon size={18} aria-hidden />
        <span>{item.label}</span>
        {"badge" in item && item.badge && pending > 0 && (
          <span className="count" aria-label={`${pending} pending`}>
            {pending}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="shell">
      {open && <div className="scrim" aria-hidden onClick={() => setOpen(false)} />}
      <aside className="sidebar" data-open={open} aria-label="Main navigation">
        <div className="brand">
          <span className="brand-mark">
            <TerminalSquare size={18} aria-hidden />
          </span>
          <div>
            <div className="brand-name">OpsPilot</div>
            <div className="brand-sub">AI support automation</div>
          </div>
          <button
            className="btn btn-ghost icon-btn topbar-close"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            style={{ marginLeft: "auto", display: open ? undefined : "none" }}
          >
            <X size={18} />
          </button>
        </div>
        <nav className="nav">
          <div className="nav-label">Operate</div>
          {NAV.map(link)}
          <div className="nav-label">Under the hood</div>
          {LEARN.map(link)}
        </nav>
        <div className="sidebar-foot">
          <span className="row" style={{ gap: 6 }}>
            <span
              className={`badge ${apiState === "online" ? "tone-ok" : apiState === "offline" ? "tone-bad" : "tone-warn"}`}
            >
              {apiState === "online" ? "API online" : apiState === "offline" ? "API offline" : "Connecting"}
            </span>
          </span>
          {health && (
            <span className="mono xs">
              planner: {health.planner} · tools via {health.transport}
            </span>
          )}
          <a href="https://github.com/nilaysrivastava/opspilot" target="_blank" rel="noreferrer">
            <Code2 size={14} aria-hidden /> Source on GitHub
          </a>
          <span className="xs">Synthetic demo data. Nothing is emailed.</span>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="btn btn-ghost icon-btn" aria-label="Open menu" onClick={() => setOpen(true)}>
            <Menu size={20} />
          </button>
          <span className="brand-name">OpsPilot</span>
          <Link href="/approvals" className="btn btn-ghost btn-sm" aria-label={`${pending} approvals pending`}>
            <ShieldCheck size={16} aria-hidden /> {pending}
          </Link>
        </header>
        <main className="content" id="main">
          <ApiBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
