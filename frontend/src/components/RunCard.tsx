"use client";

import { ArrowUpRight, Bot } from "lucide-react";
import Link from "next/link";
import { timeAgo, type Action, type Run } from "@/lib/api";
import { StatusBadge } from "./StatusBadge";
import { ToolCallCard } from "./ToolCallCard";

interface Props {
  run: Run;
  busy?: boolean;
  onApprove?: (a: Action) => void;
  onReject?: (a: Action) => void;
  compact?: boolean;
  headingLevel?: "h1" | "h2" | "h3";
}

const OUTCOME_HELP: Record<string, string> = {
  refused: "The guardrail policy or planner declined this request. Nothing was run.",
  needs_clarification: "The agent needs more detail, usually a ticket id such as T-1001.",
  awaiting_approval: "Read-only steps ran. Steps that change data are waiting for your approval.",
  completed: "All steps finished.",
  failed: "A step failed, so later steps were skipped.",
};

export function RunCard({ run, busy, onApprove, onReject, compact, headingLevel = "h2" }: Props) {
  const H = headingLevel;
  return (
    <section className="card fade-in" aria-label={`Run ${run.id}`}>
      <div className="card-head">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}>
            <Bot size={16} className="subtle" aria-hidden />
            <H style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{run.instruction}</H>
          </div>
          <p className="xs subtle mono" style={{ marginTop: 4 }}>
            run #{run.id} · intent {run.intent ?? "-"} · {run.planner} · {timeAgo(run.created_at)}
          </p>
        </div>
        <StatusBadge value={run.status} />
        {compact && (
          <Link href={`/runs/${run.id}`} className="btn btn-ghost btn-sm icon-btn" aria-label={`Open run ${run.id}`}>
            <ArrowUpRight size={16} />
          </Link>
        )}
      </div>
      {(run.message || run.actions.length === 0) && (
        <p className="small muted" style={{ padding: "12px 18px 0" }}>
          {run.message || OUTCOME_HELP[run.status]}
        </p>
      )}
      {run.actions.length > 0 ? (
        <div className="timeline">
          {run.actions.map((a) => (
            <ToolCallCard key={a.id} action={a} busy={busy} onApprove={onApprove} onReject={onReject} />
          ))}
        </div>
      ) : (
        <div style={{ height: 14 }} />
      )}
    </section>
  );
}
