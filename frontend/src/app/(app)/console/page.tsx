"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Composer } from "@/components/Composer";
import { Empty, SkeletonRows } from "@/components/Empty";
import { RunCard } from "@/components/RunCard";
import { ToolCallCard } from "@/components/ToolCallCard";
import { api, type Run } from "@/lib/api";
import { errorMessage, useApp } from "@/lib/app-context";
import { useData } from "@/lib/use-data";
import { useDecide } from "@/lib/use-decide";

export default function Console() {
  const { stats, apiState, confirm, toast, refresh } = useApp();
  const [run, setRun] = useState<Run | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const runId = run?.id;
  useEffect(() => {
    if (runId !== undefined) resultHeading.current?.focus();
  }, [runId]);
  const { data: approvals, error: queueError, setData: setApprovals } = useData(api.approvals);
  const { data: runs, error: runsError, setData: setRuns } = useData(api.runs);
  const latest = run ?? runs?.[0] ?? null;
  const { busy, approve, reject } = useDecide((r) => {
    if (latest && r.id === latest.id) setRun(r);
  });
  const queue = (approvals ?? []).filter((action) => action.run_id !== latest?.id);
  const [resetting, setResetting] = useState(false);

  async function resetDemo() {
    const ok = await confirm(
      "Start the demo over?",
      "This clears your runs, tasks and replies, and restores the 12 sample tickets in this browser’s demo.",
      "Reset",
    );
    if (!ok) return;
    setResetting(true);
    try {
      await api.reset();
      setRun(null);
      setRuns([]);
      setApprovals([]);
      toast("Demo reset");
      refresh();
    } catch (e) {
      toast(errorMessage(e), "bad");
    } finally {
      setResetting(false);
    }
  }

  return (
    <>
      <div className="page-title console-heading">
        <div>
          <h1>Console</h1>
          <p>Search tickets, triage issues, or draft replies. You review each proposed change before it runs.</p>
        </div>
      </div>

      <div className="console-workspace">
        <div className="console-main">
          <Composer onRun={setRun} />
          <section aria-labelledby="latest-title">
            <div className="block-title">
              <h2 id="latest-title" ref={resultHeading} tabIndex={-1}>Latest request</h2>
              <Link href="/runs">Run history</Link>
            </div>
            {runsError ? (
              <p role="alert" className="notice bad">{runsError}</p>
            ) : latest ? (
              <RunCard run={latest} busy={busy} onApprove={approve} onReject={reject} link decisionFirst />
            ) : !runs ? (
              <SkeletonRows rows={2} />
            ) : (
              <Empty title="Your first request starts here">Choose an example or write your own, then select Run.</Empty>
            )}
          </section>
        </div>

        <aside className="console-sidebar" aria-label="Demo workspace">
          <div className="block-title">
            <h2>Sample queue</h2>
          </div>
          <div className="facts" aria-label="Queue at a glance">
            <Link href="/tickets?status=open" className="fact">
              <span className="n">{stats ? stats.tickets.open ?? 0 : "–"}</span>
              <span className="l">Open tickets</span>
            </Link>
            <Link href="/tickets?status=open&priority=urgent" className="fact">
              <span className="n">{stats?.urgent_open ?? "–"}</span>
              <span className="l">Urgent open</span>
            </Link>
            <Link href="/approvals" className="fact">
              <span className="n">{stats?.pending_approvals ?? "–"}</span>
              <span className="l">To approve</span>
            </Link>
            <Link href="/runs" className="fact">
              <span className="n">{stats?.runs ?? "–"}</span>
              <span className="l">Requests</span>
            </Link>
          </div>
          {(queue.length > 0 || queueError) && (
            <section className="other-approvals" aria-labelledby="queue-title">
              <div className="block-title">
                <h2 id="queue-title">Other approvals</h2>
                <Link href="/approvals">Open queue <ArrowRight size={14} aria-hidden /></Link>
              </div>
              {queueError && <p role="alert">{queueError}</p>}
              <div className="approval-stack">
                {queue.slice(0, 3).map((action) => (
                  <ToolCallCard key={action.id} action={action} busy={busy} onApprove={approve} onReject={reject} />
                ))}
              </div>
              {queue.length > 3 && <Link className="link" href="/approvals">View all approvals</Link>}
            </section>
          )}
          <div className="workspace-foot">
            <p>Sample data for this browser session.</p>
            <button className="btn btn-quiet" onClick={resetDemo} disabled={apiState !== "online" || resetting || busy}>
              <RotateCcw size={15} aria-hidden /> {resetting ? "Resetting…" : "Reset my demo"}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
