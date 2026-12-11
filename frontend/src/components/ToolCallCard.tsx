"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import type { Action } from "@/lib/api";
import { TOOL_LABEL } from "@/lib/labels";
import { isSideEffect } from "@/lib/tools";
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
  if (key === "ticket_id" && typeof v === "string") return <Link href={`/tickets/${v}`}>{v}</Link>;
  return typeof v === "string" ? v : JSON.stringify(v);
}

/** One step of a run, drawn as a point on a timeline. */
export function ToolCallCard({ action, onApprove, onReject, busy }: Props) {
  const pending = action.state === "pending_approval";
  const args = Object.entries(action.args);
  return (
    <div className={`step-item ${STEP_TONE[action.state] ?? ""}`} data-testid="tool-card">
      <div className="step-top">
        <span className="grow">{TOOL_LABEL[action.tool] ?? action.tool}</span>
        {isSideEffect(action.tool) && <span className="tag change">changes data</span>}
        <StatusBadge value={action.state} />
      </div>
      <div className="step-desc">
        <code>{action.tool}</code>
      </div>
      {args.length > 0 && (
        <dl className="kv">
          {args.map(([k, v]) => (
            <div key={k} style={{ display: "contents" }}>
              <dt>{k.replace("_", " ")}</dt>
              <dd>{value(k, v)}</dd>
            </div>
          ))}
        </dl>
      )}
      {action.result && (
        <details className="peek">
          <summary>What it returned</summary>
          <pre>{JSON.stringify(action.result, null, 2)}</pre>
        </details>
      )}
      {action.error && <p className="step-error">{action.error}</p>}
      {pending && onApprove && onReject && (
        <div className="step-actions">
          <button className="btn btn-solid btn-sm" disabled={busy} onClick={() => onApprove(action)}>
            <Check size={16} aria-hidden /> Approve
          </button>
          <button className="btn btn-quiet btn-sm" disabled={busy} onClick={() => onReject(action)}>
            <X size={16} aria-hidden /> Reject
          </button>
        </div>
      )}
    </div>
  );
}
