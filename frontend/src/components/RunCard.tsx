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
  headingLevel?: "h1" | "h2" | "h3";
}

const EXPLAIN: Record<string, string> = {
  refused: "Nothing was run. This request is outside what OpsPilot is allowed to do.",
  needs_clarification: "Nothing was run. Say which ticket, for example T-1001.",
  awaiting_approval: "The reading is done. The steps that change data are waiting for you.",
  failed: "A step failed, so the steps after it were skipped.",
};

/** A run: the request, what happened, and its steps on a timeline. */
export function RunCard({ run, busy, onApprove, onReject, link, headingLevel = "h3" }: Props) {
  const H = headingLevel;
  const title = link ? <Link href={`/runs/${run.id}`}>{run.instruction}</Link> : run.instruction;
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
      {run.actions.length > 0 && (
        <div className="timeline">
          {run.actions.map((a) => (
            <ToolCallCard key={a.id} action={a} busy={busy} onApprove={onApprove} onReject={onReject} />
          ))}
        </div>
      )}
    </article>
  );
}
