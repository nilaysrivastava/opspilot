"use client";

import { isSideEffect, toolSpec } from "@/lib/tools";
import type { Action } from "@/lib/api";
import { StatusBadge } from "./StatusBadge";

interface Props {
  action: Action;
  onApprove?: (id: number) => void;
  onReject?: (id: number) => void;
  busy?: boolean;
}

/** One tool call: used in the run timeline and in the approval queue. */
export function ToolCallCard({ action, onApprove, onReject, busy }: Props) {
  const spec = toolSpec(action.tool);
  const pending = action.state === "pending_approval";
  const args = Object.entries(action.args);
  return (
    <div className={`card tool ${pending ? "tool-pending" : ""}`} data-testid="tool-card">
      <div className="tool-head">
        <code className="tool-name">{action.tool}</code>
        {isSideEffect(action.tool) && <span className="badge badge-side">side effect</span>}
        <StatusBadge value={action.state} />
      </div>
      {spec && <p className="tool-desc">{spec.description}</p>}
      <dl className="args">
        {args.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{typeof v === "string" ? v : JSON.stringify(v)}</dd>
          </div>
        ))}
      </dl>
      {action.result && (
        <details>
          <summary>result</summary>
          <pre>{JSON.stringify(action.result, null, 2)}</pre>
        </details>
      )}
      {action.error && <p className="error">{action.error}</p>}
      {pending && onApprove && onReject && (
        <div className="actions">
          <button className="btn btn-primary" disabled={busy} onClick={() => onApprove(action.id)}>
            Approve
          </button>
          <button className="btn" disabled={busy} onClick={() => onReject(action.id)}>
            Reject
          </button>
        </div>
      )}
    </div>
  );
}
