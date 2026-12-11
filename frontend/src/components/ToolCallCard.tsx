"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { isSideEffect, toolSpec } from "@/lib/tools";
import type { Action } from "@/lib/api";
import { StatusBadge } from "./StatusBadge";

interface Props {
  action: Action;
  onApprove?: (action: Action) => void;
  onReject?: (action: Action) => void;
  busy?: boolean;
}

function renderValue(key: string, v: unknown) {
  if (key === "ticket_id" && typeof v === "string")
    return (
      <Link href={`/tickets/${v}`} className="mono" style={{ color: "var(--info)" }}>
        {v}
      </Link>
    );
  return typeof v === "string" ? v : JSON.stringify(v);
}

/** One tool call. Used in run timelines, ticket activity and the approval queue. */
export function ToolCallCard({ action, onApprove, onReject, busy }: Props) {
  const spec = toolSpec(action.tool);
  const pending = action.state === "pending_approval";
  const args = Object.entries(action.args);
  return (
    <div className={`tool ${pending ? "tool-pending" : ""}`} data-testid="tool-card">
      <div className="tool-head">
        <span className="tool-seq">#{action.seq + 1}</span>
        <code className="tool-name grow">{action.tool}</code>
        {isSideEffect(action.tool) && <span className="badge tone-side plain">side effect</span>}
        <StatusBadge value={action.state} />
      </div>
      {spec && <p className="tool-desc">{spec.description}</p>}
      {args.length > 0 && (
        <dl className="args">
          {args.map(([k, v]) => (
            <div key={k} style={{ display: "contents" }}>
              <dt>{k}</dt>
              <dd>{renderValue(k, v)}</dd>
            </div>
          ))}
        </dl>
      )}
      {action.result && (
        <details className="result">
          <summary>View result</summary>
          <pre>{JSON.stringify(action.result, null, 2)}</pre>
        </details>
      )}
      {action.error && <p className="error-text">{action.error}</p>}
      {pending && onApprove && onReject && (
        <div className="actions">
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => onApprove(action)}>
            <Check size={16} aria-hidden /> Approve
          </button>
          <button className="btn btn-sm" disabled={busy} onClick={() => onReject(action)}>
            <X size={16} aria-hidden /> Reject
          </button>
        </div>
      )}
    </div>
  );
}
