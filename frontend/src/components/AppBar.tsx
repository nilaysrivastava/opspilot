"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/app-context";
import { Wordmark } from "./Wordmark";

const TABS = [
  { href: "/console", label: "Console" },
  { href: "/approvals", label: "Approvals", badge: true },
  { href: "/tickets", label: "Tickets" },
  { href: "/runs", label: "History" },
  { href: "/research", label: "Research" },
  { href: "/tools", label: "Tools" },
];

export function AppBar() {
  const path = usePathname();
  const { stats, apiState } = useApp();
  const [open, setOpen] = useState(false);
  const pending = stats?.pending_approvals ?? 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const dot = apiState === "online" ? "on" : apiState === "offline" ? "off" : "wait";
  const dotLabel = apiState === "online" ? "Live" : apiState === "offline" ? "Offline" : "Connecting";

  return (
    <header className="appbar">
      <div className="wrap">
        <Wordmark />
        <nav className="tabs" data-open={open} aria-label="App">
          {TABS.map((t) => {
            const current = path === t.href || path.startsWith(`${t.href}/`);
            return (
              <Link
                key={t.href}
                href={t.href}
                className="tab"
                aria-current={current ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {t.label}
                {t.badge && pending > 0 && (
                  <span className="count" aria-label={`${pending} waiting`}>
                    {pending}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="appbar-right">
          <span className={`api-dot ${dot}`} title="Connection to the demo API">
            <span className="hide-sm">{dotLabel}</span>
          </span>
          <button
            className="btn btn-quiet icon-btn menu-btn"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}
