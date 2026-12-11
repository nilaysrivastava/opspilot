"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Empty, SkeletonRows } from "@/components/Empty";
import { StatusBadge } from "@/components/StatusBadge";
import { api, timeAgo } from "@/lib/api";
import { INTENT_LABEL } from "@/lib/labels";
import { useData } from "@/lib/use-data";

export default function Runs() {
  const { data: runs, error } = useData(api.runs);
  return (
    <>
      <div className="page-title">
        <div>
          <h1>History</h1>
          <p>Every request, what the agent took it to mean, and how it ended.</p>
        </div>
      </div>
      {error && <div className="notice bad">{error}</div>}
      <div style={{ borderTop: "1px solid var(--ink)" }}>
        {!runs ? (
          <SkeletonRows rows={5} />
        ) : runs.length === 0 ? (
          <Empty title="No requests yet">
            Start one from the{" "}
            <Link href="/console" className="link">
              console
            </Link>
            .
          </Empty>
        ) : (
          <ul className="list">
            {runs.map((r) => (
              <li key={r.id}>
                <Link href={`/runs/${r.id}`} className="list-row runs-row">
                  <span className="mono small faint">#{r.id}</span>
                  <span style={{ minWidth: 0 }}>
                    <span className="row-title">“{r.instruction}”</span>
                    <span className="row-sub" style={{ display: "block" }}>
                      {r.actions.length} step{r.actions.length === 1 ? "" : "s"}
                    </span>
                    <span className="history-mobile row-sub">
                      <StatusBadge value={r.status} /> <span>{timeAgo(r.created_at)}</span>
                    </span>
                  </span>
                  <span className="hide-md small muted">{r.intent ? INTENT_LABEL[r.intent] ?? r.intent : "–"}</span>
                  <span className="hide-md">
                    <StatusBadge value={r.status} />
                  </span>
                  <span className="hide-md small faint">{timeAgo(r.created_at)}</span>
                  <ChevronRight size={16} className="chev" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
