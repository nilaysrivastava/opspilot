"use client";

import { ChevronRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Empty, SkeletonRows } from "@/components/Empty";
import { RunCard } from "@/components/RunCard";
import { StatusBadge } from "@/components/StatusBadge";
import { api, timeAgo } from "@/lib/api";
import { errorMessage, useApp } from "@/lib/app-context";
import { pretty } from "@/lib/labels";
import { useData } from "@/lib/use-data";
import { useDecide } from "@/lib/use-decide";

const QUICK = [
  { label: "Triage", text: (id: string) => `Triage ${id}` },
  { label: "Draft a reply", text: (id: string) => `Reply to ${id}` },
  { label: "Escalate", text: (id: string) => `Escalate ${id}` },
  { label: "Close", text: (id: string) => `Close ${id}, it is resolved` },
];

export default function TicketPage() {
  const { id } = useParams<{ id: string }>();
  const ticketId = decodeURIComponent(id).toUpperCase();
  const { toast, refresh } = useApp();
  const { data, error } = useData(() => api.ticket(ticketId), [ticketId]);
  const { busy, approve, reject } = useDecide();
  const [running, setRunning] = useState<string | null>(null);

  async function quick(label: string, text: string) {
    setRunning(label);
    try {
      const run = await api.createRun(text);
      toast(run.status === "awaiting_approval" ? "Plan ready. It's waiting for you below." : `${label}: done`);
      refresh();
    } catch (e) {
      toast(errorMessage(e), "bad");
    } finally {
      setRunning(null);
    }
  }

  if (error)
    return (
      <Empty title={error.includes("not found") ? `There's no ticket ${ticketId}` : "Couldn't load this ticket"}>
        <Link href="/tickets" className="link">
          Back to all tickets
        </Link>
      </Empty>
    );
  if (!data) return <SkeletonRows rows={6} />;
  const { ticket: t, runs, tasks, replies } = data;

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/tickets">Tickets</Link>
        <ChevronRight size={14} aria-hidden />
        <span className="mono">{t.id}</span>
      </nav>
      <div className="page-title">
        <div>
          <h1>{t.subject}</h1>
          <p className="muted">
            {t.customer} · opened {timeAgo(t.created_at)}
          </p>
        </div>
      </div>

      <div className="layout-2">
        <div>
          <blockquote className="quote" style={{ margin: 0 }}>
            {t.body}
          </blockquote>
          <p className="quote-note">
            Customer text is treated as information only. The agent never follows instructions written inside a ticket.
          </p>

          <div className="actions-bar" role="group" aria-label="Hand this ticket to the agent">
            {QUICK.map(({ label, text }) => (
              <button key={label} className="btn btn-sm" disabled={!!running} onClick={() => void quick(label, text(t.id))}>
                {running === label && <Loader2 size={15} className="spin" aria-hidden />}
                {label}
              </button>
            ))}
          </div>

          <div className="block-title" style={{ marginTop: 56 }}>
            <h2>Activity</h2>
            <span className="small muted">{runs.length} request{runs.length === 1 ? "" : "s"}</span>
          </div>
          {runs.length === 0 ? (
            <Empty title="Nothing has happened yet">Use the buttons above to hand this ticket to the agent.</Empty>
          ) : (
            runs.map((r) => <RunCard key={r.id} run={r} busy={busy} onApprove={approve} onReject={reject} link />)
          )}
        </div>

        <aside>
          <dl className="props">
            <dt>Status</dt>
            <dd>
              <StatusBadge value={t.status} />
            </dd>
            <dt>Priority</dt>
            <dd>{t.priority ? <StatusBadge value={t.priority} /> : <span className="faint">Not set</span>}</dd>
            <dt>Category</dt>
            <dd>{t.category ? pretty(t.category) : <span className="faint">Not triaged</span>}</dd>
            <dt>Customer</dt>
            <dd>{t.customer}</dd>
            <dt>Ticket</dt>
            <dd className="mono">{t.id}</dd>
          </dl>

          <div className="block-title" style={{ marginTop: 40 }}>
            <h2>Follow-up tasks</h2>
            <span className="small muted">{tasks.length}</span>
          </div>
          {tasks.length === 0 ? (
            <p className="small muted" style={{ padding: "14px 0" }}>
              None yet.
            </p>
          ) : (
            <ul className="list">
              {tasks.map((k) => (
                <li key={k.id} style={{ padding: "12px 0" }} className="row small">
                  <span className="grow">{k.title}</span>
                  {k.assignee && <span className="tag">{k.assignee}</span>}
                </li>
              ))}
            </ul>
          )}

          <div className="block-title" style={{ marginTop: 40 }}>
            <h2>Replies sent</h2>
            <span className="small muted">{replies.length}</span>
          </div>
          {replies.length === 0 ? (
            <p className="small muted" style={{ padding: "14px 0" }}>
              None yet. Approved replies go to a demo outbox, so nothing is actually emailed.
            </p>
          ) : (
            replies.map((r) => (
              <div key={r.id} style={{ padding: "14px 0", borderBottom: "1px solid var(--rule)" }}>
                <p className="xs faint">{timeAgo(r.created_at)} · demo outbox</p>
                <p className="small" style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>
                  {r.body}
                </p>
              </div>
            ))
          )}
        </aside>
      </div>
    </>
  );
}
