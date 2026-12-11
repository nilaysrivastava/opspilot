"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Empty, SkeletonRows } from "@/components/Empty";
import { ToolCallCard } from "@/components/ToolCallCard";
import { api, type Action, type Run } from "@/lib/api";
import { useData } from "@/lib/use-data";
import { useDecide } from "@/lib/use-decide";

export default function Approvals() {
  const { data: queue, error } = useData(api.approvals);
  const { data: runs } = useData(api.runs);
  const { busy, approve, reject } = useDecide();

  const byRun = new Map<number, Action[]>();
  for (const a of queue ?? []) byRun.set(a.run_id ?? 0, [...(byRun.get(a.run_id ?? 0) ?? []), a]);
  const runOf = (id: number): Run | undefined => runs?.find((r) => r.id === id);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Approvals</h1>
          <p>
            Every step that changes data (ticket updates, new tasks, customer replies) stops here. The
            agent cannot run them on its own.
          </p>
        </div>
      </div>
      {error && <div className="banner bad">{error}</div>}
      {!queue ? (
        <div className="card">
          <SkeletonRows />
        </div>
      ) : queue.length === 0 ? (
        <div className="card">
          <Empty icon={ShieldCheck} title="You're all caught up">
            Run something from the <Link href="/" style={{ color: "var(--accent)" }}>console</Link> to queue new actions.
          </Empty>
        </div>
      ) : (
        <div className="stack">
          {[...byRun.entries()].map(([runId, actions]) => {
            const run = runOf(runId);
            return (
              <section key={runId} className="card" aria-label={`Run ${runId}`}>
                <div className="card-head">
                  <div className="grow">
                    <h2>{run?.instruction ?? `Run #${runId}`}</h2>
                    <p className="xs subtle mono" style={{ marginTop: 4 }}>
                      run #{runId} · {actions.length} step{actions.length > 1 ? "s" : ""} waiting
                    </p>
                  </div>
                  <Link href={`/runs/${runId}`} className="btn btn-ghost btn-sm">
                    Full run
                  </Link>
                </div>
                <div className="timeline">
                  {actions.map((a) => (
                    <ToolCallCard key={a.id} action={a} busy={busy} onApprove={approve} onReject={reject} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
