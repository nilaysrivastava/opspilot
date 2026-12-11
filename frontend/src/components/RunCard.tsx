"use client";

import Link from "next/link";
import { timeAgo, type Action, type Run } from "@/lib/api";
import { INTENT_LABEL } from "@/lib/labels";
import { StatusBadge } from "./StatusBadge";
import { ToolCallCard } from "./ToolCallCard";

interface Props {
  run: Run;
  busy?: boolean;
  onApprove?: (a: Action) => void;
  onReject?: (a: Action) => void;
  link?: boolean;
  decisionFirst?: boolean;
  headingLevel?: "h1" | "h2" | "h3";
}

const EXPLAIN: Record<string, string> = {
  refused: "Nothing was run. This request is outside what OpsPilot is allowed to do.",
  needs_clarification: "Nothing was run. Say which ticket, for example T-1001.",
  awaiting_approval: "The reading is done. The steps that change data are waiting for you.",
  failed: "A step failed. Open the tool details to see what happened.",
  rejected: "The proposed changes were rejected.",
  partially_applied: "Some changes were approved and others were rejected.",
};

/** A run: the request, what happened, and its steps on a timeline. */
export function RunCard({ run, busy, onApprove, onReject, link, decisionFirst = false, headingLevel = "h3" }: Props) {
  const H = headingLevel;
  const title = link ? <Link href={`/runs/${run.id}`}>{run.instruction}</Link> : run.instruction;
  const pending = decisionFirst ? run.actions.filter((a) => a.state === "pending_approval") : [];
  const steps = pending.length > 0 ? run.actions.filter((a) => a.state !== "pending_approval") : run.actions;
  const timeline = steps.length > 0 && (
    <div className="timeline">
      {steps.map((a) => <ToolCallCard key={a.id} action={a} busy={busy} onApprove={onApprove} onReject={onReject} />)}
    </div>
  );
  return (
    <article className="run fade" aria-label={`Run ${run.id}`}>
      <div className="run-head">
        <H className="grow" style={headingLevel === "h1" ? { fontSize: "clamp(34px,4vw,48px)" } : undefined}>
          “{title}”
        </H>
        <StatusBadge value={run.status} />
      </div>
      <p className="run-meta">
        #{run.id} · {run.intent ? INTENT_LABEL[run.intent] ?? run.intent : "no intent"} · {timeAgo(run.created_at)}
      </p>
      {(run.message || EXPLAIN[run.status]) && <p className="run-msg">{run.message || EXPLAIN[run.status]}</p>}
      {pending.length > 0 && (
        <div className="approval-stack">
          {pending.map((a) => <ToolCallCard key={a.id} action={a} busy={busy} onApprove={onApprove} onReject={onReject} />)}
        </div>
      )}
      {pending.length > 0 && timeline
        ? <details className="run-trace"><summary>Read-only steps</summary>{timeline}</details>
        : timeline}
    </article>
  );
}
