"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import type { Action } from "@/lib/api";
import { TOOL_LABEL } from "@/lib/labels";
import { isSideEffect } from "@/lib/tools";
import { ApprovalProposal } from "./ApprovalProposal";
import { StatusBadge } from "./StatusBadge";

interface Props {
  action: Action;
  onApprove?: (action: Action) => void;
  onReject?: (action: Action) => void;
  busy?: boolean;
}

const STEP_TONE: Record<string, string> = {
  executed: "s-ok",
  approved: "s-ok",
  pending_approval: "s-wait",
  failed: "s-bad",
  rejected: "s-skip",
  skipped: "s-skip",
};

function value(key: string, v: unknown) {
  if (key === "ticket_id" && typeof v === "string") return <Link href={`/tickets/${encodeURIComponent(v)}`}>{v}</Link>;
  return typeof v === "string" ? v : JSON.stringify(v);
}

function isSearchHit(value: unknown): value is { id: string; subject: string; status: string } {
  if (typeof value !== "object" || value === null) return false;
  const ticket = value as Record<string, unknown>;
  return typeof ticket.id === "string" && typeof ticket.subject === "string" && typeof ticket.status === "string";
}

/** One step of a run, drawn as a point on a timeline. */
export function ToolCallCard({ action, onApprove, onReject, busy }: Props) {
  const pending = action.state === "pending_approval";
  const hits = action.tool === "search_tickets" && Array.isArray(action.result?.tickets)
    ? action.result.tickets.filter(isSearchHit)
    : null;
  const args = Object.entries(action.args);
  const toolName = TOOL_LABEL[action.tool] ?? action.tool;
  const changesData = isSideEffect(action.tool);

  return (
    <div className={`step-item ${STEP_TONE[action.state] ?? ""}`} data-testid="tool-card">
      <div className="step-top">
        <span className="grow">{pending ? "Proposed change" : toolName}</span>
        {changesData && <span className="tag change">changes data</span>}
        <StatusBadge value={action.state} />
      </div>
      {pending && <ApprovalProposal action={action} />}
      {hits && (
        <div className="search-outcome">
          <p>
            <strong>{hits.length === 0
              ? "No matching tickets"
              : `${hits.length} ${action.args.status === "open" ? "open " : ""}ticket${hits.length === 1 ? "" : "s"} found`}</strong>
            {hits.length === 0 && <span className="muted"> · Try a shorter search or a different status.</span>}
          </p>
          {hits.length > 0 && <ul>
            {hits.map((ticket) => (
              <li key={ticket.id}>
                <Link href={`/tickets/${encodeURIComponent(ticket.id)}`}>
                  <span><span className="mono small muted">{ticket.id}</span> {ticket.subject}</span>
                  <StatusBadge value={ticket.status} />
                </Link>
              </li>
            ))}
          </ul>}
        </div>
      )}
      {pending && onApprove && onReject && (
        <div className="step-actions">
          <button className="btn btn-solid" disabled={busy} onClick={() => onApprove(action)}>
            <Check size={16} aria-hidden /> {action.tool === "send_reply" ? "Approve reply" : "Approve change"}
          </button>
          <button className="btn btn-quiet" disabled={busy} onClick={() => onReject(action)}>
            <X size={16} aria-hidden /> Reject
          </button>
        </div>
      )}
      <details className="peek">
        <summary>Tool details</summary>
        <div className="step-desc"><code>{action.tool}</code></div>
        {args.length > 0 && (
          <dl className="kv">
            {args.map(([k, v]) => (
              <div key={k} style={{ display: "contents" }}>
                <dt>{k.replaceAll("_", " ")}</dt>
                <dd>{pending ? String(v) : value(k, v)}</dd>
              </div>
            ))}
          </dl>
        )}
        {action.result && <pre>{JSON.stringify(action.result, null, 2)}</pre>}
      </details>
      {action.error && <p className="step-error">{action.error}</p>}
    </div>
  );
}
