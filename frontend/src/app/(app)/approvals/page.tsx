"use client";

import Link from "next/link";
import { Empty, SkeletonRows } from "@/components/Empty";
import { ToolCallCard } from "@/components/ToolCallCard";
import { api, timeAgo, type Action } from "@/lib/api";
import { useData } from "@/lib/use-data";
import { useDecide } from "@/lib/use-decide";

export default function Approvals() {
  const { data: queue, error } = useData(api.approvals);
  const { data: runs } = useData(api.runs);
  const { busy, approve, reject } = useDecide();

  const groups = new Map<number, Action[]>();
  for (const a of queue ?? []) groups.set(a.run_id ?? 0, [...(groups.get(a.run_id ?? 0) ?? []), a]);

  return (
    <>
      <div className="page-title">
        <div>
          <h1>Approvals</h1>
          <p>
            Every step that would update a ticket, create a task or message a customer stops here first. Approve it and it
            runs; reject it and nothing changes.
          </p>
        </div>
      </div>
      {error && <div className="notice bad">{error}</div>}
      {!queue ? (
        <SkeletonRows />
      ) : queue.length === 0 ? (
        <div style={{ borderTop: "1px solid var(--ink)" }}>
          <Empty title="You're all caught up">
            New requests from the{" "}
            <Link href="/console" className="link">
              console
            </Link>{" "}
            will queue their changes here.
          </Empty>
        </div>
      ) : (
        <div style={{ borderTop: "1px solid var(--ink)" }}>
          {[...groups.entries()].map(([runId, actions]) => {
            const run = runs?.find((r) => r.id === runId);
            return (
              <section key={runId} className="run" aria-label={`Request ${runId}`}>
                <div className="run-head">
                  <h2 className="grow serif" style={{ fontSize: 25 }}>
                    “<Link href={`/runs/${runId}`}>{run?.instruction ?? `Request #${runId}`}</Link>”
                  </h2>
                  <span className="xs faint mono">
                    {actions.length} waiting{run ? ` · ${timeAgo(run.created_at)}` : ""}
                  </span>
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
