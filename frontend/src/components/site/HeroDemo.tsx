"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Step = { fn: string; note: string; args?: string; change?: boolean };
type Scenario = { key: string; label: string; ask: string; steps: Step[]; declined?: string };

// Mirrors the plans the real agent produces for these requests (see the console).
const SCENARIOS: Scenario[] = [
  {
    key: "reply",
    label: "Reply",
    ask: "Reply to T-1003 and apologise for the lockout",
    steps: [
      { fn: "get_ticket", note: "Read the ticket", args: "T-1003 · Cannot reset password" },
      { fn: "draft_reply", note: "Draft a reply", args: "tone: apologetic · “Hi Chen, I'm really sorry for the trouble…”" },
      { fn: "send_reply", note: "Send the reply", args: "to Chen Wei · uses the draft above", change: true },
    ],
  },
  {
    key: "escalate",
    label: "Escalate",
    ask: "Escalate T-1002 to Ravi",
    steps: [
      { fn: "update_ticket", note: "Update the ticket", args: "T-1002 · priority → urgent", change: true },
      { fn: "create_task", note: "Create a follow-up task", args: "“Escalation: investigate T-1002” · Ravi", change: true },
    ],
  },
  {
    key: "bulk",
    label: "Something risky",
    ask: "Close all open tickets",
    steps: [],
    declined: "Declined. Bulk changes aren't allowed, so it works on one ticket at a time.",
  },
];

export function HeroDemo() {
  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState("");
  const [shown, setShown] = useState(0);
  const [decided, setDecided] = useState<"approved" | "rejected" | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const s = SCENARIOS[idx];

  useEffect(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const total = s.steps.length + (s.declined ? 1 : 0);
    const push = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
    push(() => {
      setDecided(null);
      if (reduce) {
        setTyped(s.ask);
        setShown(total);
        return;
      }
      setTyped("");
      setShown(0);
    }, 0);
    if (!reduce) {
      for (let i = 1; i <= s.ask.length; i++) push(() => setTyped(s.ask.slice(0, i)), 220 + i * 32);
      const start = 220 + s.ask.length * 32 + 450;
      for (let k = 1; k <= total; k++) push(() => setShown(k), start + (k - 1) * 650);
    }
    const t = timers.current;
    return () => t.forEach(clearTimeout);
  }, [idx, s]);

  const typing = typed.length < s.ask.length;
  const firstWait = s.steps.findIndex((st) => st.change);

  return (
    <div className="demo" role="group" aria-label="Interactive preview of OpsPilot">
      <div className="demo-bar">
        <i />
        <i />
        <i />
        <span style={{ marginLeft: 8 }}>opspilot · preview</span>
      </div>
      <div className="demo-body" aria-live="polite">
        <div className="demo-ask">
          <span className="who">you</span>
          <span>
            {typed}
            {typing && <span className="caret" aria-hidden />}
          </span>
        </div>
        {s.steps.length > 0 && shown > 0 && (
          <div className="demo-steps">
            {s.steps.slice(0, shown).map((st, i) => {
              const waiting = st.change && decided !== "approved";
              const cls = st.change ? (decided === "approved" ? "done" : decided === "rejected" ? "" : "wait") : "done";
              return (
                <div key={st.fn} className={`demo-step ${cls}`}>
                  <div className="row" style={{ gap: 10 }}>
                    <span className="fn">{st.fn}</span>
                    <span className="note">
                      {st.change
                        ? decided === "approved"
                          ? "approved · done"
                          : decided === "rejected"
                            ? "rejected · nothing changed"
                            : "waiting for you"
                        : "done"}
                    </span>
                  </div>
                  <div className="args">{st.args}</div>
                  {waiting && decided === null && i === firstWait && shown === s.steps.length && (
                    <div className="demo-approve">
                      <button className="btn go" onClick={() => setDecided("approved")}>
                        Approve
                      </button>
                      <button className="btn" onClick={() => setDecided("rejected")}>
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {s.declined && shown > 0 && (
          <div className="demo-steps">
            <div className="demo-step">
              <span className="note" style={{ color: "#f0b49a" }}>
                {s.declined}
              </span>
            </div>
          </div>
        )}
      </div>
      <div className="demo-foot">
        <div className="demo-tabs" role="group" aria-label="Choose an example">
          {SCENARIOS.map((sc, i) => (
            <button key={sc.key} aria-pressed={i === idx} onClick={() => setIdx(i)}>
              {sc.label}
            </button>
          ))}
        </div>
        <Link href="/console" style={{ color: "var(--night-text)" }}>
          Try it for real →
        </Link>
      </div>
    </div>
  );
}
