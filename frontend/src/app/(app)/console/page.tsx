"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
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

export default function Console() {
  const { stats, confirm, toast, refresh } = useApp();
  const [run, setRun] = useState<Run | null>(null);
  const { data: approvals } = useData(api.approvals);
  const { data: runs } = useData(api.runs);
  const latest = run ?? runs?.[0] ?? null;
  const { busy, approve, reject } = useDecide((r) => {
    if (latest && r.id === latest.id) setRun(r);
  });
  const queue = approvals ?? [];

  async function resetDemo() {
    const ok = await confirm(
      "Start the demo over?",
      "This clears every run, task and reply, and puts the 12 sample tickets back the way they were.",
      "Reset",
    );
    if (!ok) return;
    try {
      await api.reset();
      setRun(null);
      toast("Demo reset");
      refresh();
    } catch (e) {
      toast(errorMessage(e), "bad");
    }
  }

  return (
    <>
      <div className="page-title">
        <div>
          <h1>Console</h1>
          <p>Ask for something. You&apos;ll see each step, and anything that changes data waits for you.</p>
        </div>
        <button className="btn btn-quiet btn-sm" onClick={resetDemo}>
          <RotateCcw size={15} aria-hidden /> Reset demo
        </button>
      </div>

      <Composer onRun={setRun} />

      <div className="facts" aria-label="Queue at a glance">
        <Link href="/tickets?status=open" className="fact">
          <div className="n">{stats?.tickets?.open ?? "–"}</div>
          <div className="l">open tickets</div>
        </Link>
        <Link href="/tickets?priority=urgent" className="fact">
          <div className="n">{stats?.urgent_open ?? "–"}</div>
          <div className="l">marked urgent</div>
        </Link>
        <Link href="/approvals" className="fact">
          <div className="n" style={queue.length ? { color: "var(--accent)" } : undefined}>
            {stats?.pending_approvals ?? "–"}
          </div>
          <div className="l">waiting for you</div>
        </Link>
        <Link href="/runs" className="fact">
          <div className="n">{stats?.runs ?? "–"}</div>
          <div className="l">requests so far</div>
        </Link>
      </div>

      <div className="layout-2" style={{ marginTop: 56 }}>
        <section aria-labelledby="latest-title">
          <div className="block-title">
            <h2 id="latest-title">Latest request</h2>
            <Link href="/runs">All history</Link>
          </div>
          {latest ? (
            <RunCard run={latest} busy={busy} onApprove={approve} onReject={reject} link />
          ) : (
            <Empty title="Nothing yet">Pick one of the examples above to see what it does.</Empty>
          )}
        </section>
        <section aria-labelledby="queue-title">
          <div className="block-title">
            <h2 id="queue-title">Waiting for you {queue.length > 0 && <span className="accent">({queue.length})</span>}</h2>
            <Link href="/approvals">Open queue</Link>
          </div>
          {queue.length === 0 ? (
            <Empty title="All clear">Steps that would change data show up here before they run.</Empty>
          ) : (
            <div className="timeline" style={{ marginTop: 18 }}>
              {queue.slice(0, 3).map((a) => (
                <ToolCallCard key={a.id} action={a} busy={busy} onApprove={approve} onReject={reject} />
              ))}
              {queue.length > 3 && (
                <Link href="/approvals" className="arrow-link small" style={{ padding: "8px 0" }}>
                  {queue.length - 3} more <ArrowRight size={14} aria-hidden />
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
