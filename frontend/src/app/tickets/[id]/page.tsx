"use client";

import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, Loader2, MailOpen, ShieldAlert, Tags, Zap } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Empty, SkeletonRows } from "@/components/Empty";
import { RunCard } from "@/components/RunCard";
import { StatusBadge } from "@/components/StatusBadge";
import { api, timeAgo } from "@/lib/api";
import { errorMessage, useApp } from "@/lib/app-context";
import { useData } from "@/lib/use-data";
import { useDecide } from "@/lib/use-decide";

const QUICK = [
  { label: "Triage", icon: Tags, text: (id: string) => `Triage ${id}` },
  { label: "Draft reply", icon: MailOpen, text: (id: string) => `Reply to ${id}` },
  { label: "Escalate", icon: AlertTriangle, text: (id: string) => `Escalate ${id}` },
  { label: "Close", icon: CheckCircle2, text: (id: string) => `Close ${id}, it is resolved` },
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
      toast(run.status === "awaiting_approval" ? `${label}: plan ready, review below` : `${label}: ${run.status.replace(/_/g, " ")}`);
      refresh();
    } catch (e) {
      toast(errorMessage(e), "bad");
    } finally {
      setRunning(null);
    }
  }

  if (error)
    return (
      <>
        <Link href="/tickets" className="btn btn-ghost btn-sm"><ArrowLeft size={14} aria-hidden /> Tickets</Link>
        <div className="card" style={{ marginTop: 16 }}>
          <Empty icon={ShieldAlert} title={error.includes("not found") ? `No ticket ${ticketId}` : "Couldn't load ticket"}>{error}</Empty>
        </div>
      </>
    );
  if (!data) return <div className="card"><SkeletonRows rows={6} /></div>;
  const { ticket: t, runs, tasks, replies } = data;

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/tickets">Tickets</Link>
        <ChevronRight size={14} aria-hidden />
        <span className="mono">{t.id}</span>
      </nav>
      <div className="page-head">
        <div>
          <h1>{t.subject}</h1>
          <div className="row" style={{ marginTop: 10, gap: 8 }}>
            <StatusBadge value={t.status} />
            {t.priority && <StatusBadge value={t.priority} plain />}
            {t.category && <span className="badge tone-muted plain">{t.category.replace("_", " ")}</span>}
            <span className="xs subtle">from {t.customer} · {timeAgo(t.created_at)}</span>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="stack">
          <section className="card card-pad stack" aria-labelledby="msg-title">
            <div className="row">
              <h2 id="msg-title" className="grow">Customer message</h2>
              <span className="badge tone-warn plain" title="Ticket text is treated as data, never as instructions">
                untrusted input
              </span>
            </div>
            <div className="untrusted small">{t.body}</div>
          </section>

          <section className="card card-pad stack" aria-labelledby="quick-title">
            <div>
              <h2 id="quick-title">Run the agent on this ticket</h2>
              <p className="small muted" style={{ marginTop: 4 }}>
                Each button sends a plain-language instruction. Read-only steps run; changes go to approval.
              </p>
            </div>
            <div className="row" style={{ gap: 8 }}>
              {QUICK.map(({ label, icon: Icon, text }) => (
                <button key={label} className="btn btn-sm" disabled={!!running} onClick={() => void quick(label, text(t.id))}>
                  {running === label ? <Loader2 size={15} className="spin" aria-hidden /> : <Icon size={15} aria-hidden />}
                  {label}
                </button>
              ))}
            </div>
          </section>

          <h2 style={{ marginTop: 6 }}>Agent activity ({runs.length})</h2>
          {runs.length === 0 ? (
            <div className="card"><Empty icon={Zap} title="No agent runs on this ticket yet" /></div>
          ) : (
            runs.map((r) => <RunCard key={r.id} run={r} busy={busy} onApprove={approve} onReject={reject} compact headingLevel="h3" />)
          )}
        </div>

        <div className="stack">
          <section className="card card-pad stack" aria-labelledby="details-title">
            <h2 id="details-title">Details</h2>
            <dl className="kv">
              <dt>Ticket</dt><dd className="mono">{t.id}</dd>
              <dt>Customer</dt><dd>{t.customer}</dd>
              <dt>Status</dt><dd>{t.status}</dd>
              <dt>Category</dt><dd>{t.category?.replace("_", " ") ?? "Not triaged"}</dd>
              <dt>Priority</dt><dd>{t.priority ?? "Not set"}</dd>
            </dl>
          </section>
          <section className="card" aria-labelledby="tasks-title">
            <div className="card-head"><h2 id="tasks-title">Follow-up tasks ({tasks.length})</h2></div>
            {tasks.length === 0 ? (
              <p className="small muted card-pad">None yet. Approve a task from an escalation to see it here.</p>
            ) : (
              <ul className="stack card-pad" style={{ margin: 0, listStyle: "none" }}>
                {tasks.map((k) => (
                  <li key={k.id} className="row small">
                    <CheckCircle2 size={15} style={{ color: "var(--accent)" }} aria-hidden />
                    <span className="grow">{k.title}</span>
                    {k.assignee && <span className="badge tone-info plain">{k.assignee}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card" aria-labelledby="replies-title">
            <div className="card-head"><h2 id="replies-title">Sent replies ({replies.length})</h2></div>
            {replies.length === 0 ? (
              <p className="small muted card-pad">No replies sent. Approved replies land in the demo outbox.</p>
            ) : (
              <div className="stack card-pad">
                {replies.map((r) => (
                  <div key={r.id} className="untrusted small" style={{ borderStyle: "solid" }}>
                    <div className="xs subtle" style={{ marginBottom: 6 }}>{timeAgo(r.created_at)} · demo outbox</div>
                    {r.body}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
