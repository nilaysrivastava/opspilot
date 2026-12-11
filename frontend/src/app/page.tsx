"use client";

import { AlertTriangle, ArrowRight, Inbox, ListChecks, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Composer } from "@/components/Composer";
import { Empty } from "@/components/Empty";
import { RunCard } from "@/components/RunCard";
import { ToolCallCard } from "@/components/ToolCallCard";
import { api, type Run } from "@/lib/api";
import { errorMessage, useApp } from "@/lib/app-context";
import { useData } from "@/lib/use-data";
import { useDecide } from "@/lib/use-decide";

function Stat({ label, value, href, linkText, icon: Icon }: {
  label: string; value: number | string; href: string; linkText: string; icon: typeof Inbox;
}) {
  return (
    <div className="card stat">
      <div className="stat-top">
        <span>{label}</span>
        <Icon size={16} aria-hidden />
      </div>
      <div className="stat-value">{value}</div>
      <Link className="stat-link" href={href}>
        {linkText} →
      </Link>
    </div>
  );
}

export default function Console() {
  const { stats, confirm, toast, refresh } = useApp();
  const [run, setRun] = useState<Run | null>(null);
  const { data: approvals } = useData(api.approvals);
  const { data: runs } = useData(api.runs);
  const latest = run ?? runs?.[0] ?? null;
  const { busy, approve, reject } = useDecide((r) => {
    if (latest && r.id === latest.id) setRun(r);
  });

  async function resetDemo() {
    const ok = await confirm(
      "Reset the demo?",
      "This clears all runs, approvals, tasks and replies and restores the 12 sample tickets.",
      "Reset demo",
    );
    if (!ok) return;
    try {
      await api.reset();
      setRun(null);
      toast("Demo data restored");
      refresh();
    } catch (e) {
      toast(errorMessage(e), "bad");
    }
  }

  const open = stats?.tickets?.open ?? "–";
  const queue = approvals ?? [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Agent console</h1>
          <p>
            Describe a support task in plain language. The agent plans tool calls over MCP. Read-only
            steps run straight away, and anything that changes data waits for your approval.
          </p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={resetDemo}>
          <RotateCcw size={14} aria-hidden /> Reset demo
        </button>
      </div>

      <Composer onRun={setRun} />

      <div className="grid-stats">
        <Stat label="Open tickets" value={open} href="/tickets?status=open" linkText="View queue" icon={Inbox} />
        <Stat label="Urgent & open" value={stats?.urgent_open ?? "–"} href="/tickets?priority=urgent" linkText="See urgent" icon={AlertTriangle} />
        <Stat label="Awaiting approval" value={stats?.pending_approvals ?? "–"} href="/approvals" linkText="Review" icon={ShieldCheck} />
        <Stat label="Tasks created" value={stats?.tasks ?? "–"} href="/runs" linkText="Run history" icon={ListChecks} />
      </div>

      <div className="grid-2">
        <div className="stack">
          <h2 className="sr-only">Latest run</h2>
          {latest ? (
            <RunCard run={latest} busy={busy} onApprove={approve} onReject={reject} compact />
          ) : (
            <div className="card">
              <Empty icon={Sparkles} title="No runs yet">
                Pick an example above to watch the agent plan and execute.
              </Empty>
            </div>
          )}
        </div>
        <section className="card" aria-labelledby="queue-title">
          <div className="card-head">
            <h2 id="queue-title">Approval queue</h2>
            <Link href="/approvals" className="link">
              Open all <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
          {queue.length === 0 ? (
            <Empty icon={ShieldCheck} title="Nothing waiting">
              Side-effecting steps from any run show up here.
            </Empty>
          ) : (
            <div className="timeline">
              {queue.slice(0, 3).map((a) => (
                <ToolCallCard key={a.id} action={a} busy={busy} onApprove={approve} onReject={reject} />
              ))}
              {queue.length > 3 && (
                <Link href="/approvals" className="small muted">
                  +{queue.length - 3} more waiting →
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
