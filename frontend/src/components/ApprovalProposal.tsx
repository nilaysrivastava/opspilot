import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { Action } from "@/lib/api";
import { TOOL_LABEL, pretty } from "@/lib/labels";

const FIELDS = ["status", "priority", "category"] as const;

function human(value: string | null | undefined) {
  const label = pretty(value);
  return label ? label[0].toUpperCase() + label.slice(1) : "Not set";
}

export function ApprovalProposal({ action }: { action: Action }) {
  const { args, review } = action;
  const ticket = typeof args.ticket_id === "string" ? args.ticket_id : null;
  const fields = FIELDS.filter((field) => typeof args[field] === "string");
  const title = action.tool === "send_reply"
    ? `Send a reply to ${review?.customer ?? "the customer"}`
    : action.tool === "create_task"
      ? "Create a follow-up task"
      : action.tool === "update_ticket" && args.status === "closed"
        ? `Close ${ticket ?? "the ticket"}`
        : action.tool === "update_ticket" && args.priority === "urgent"
          ? `Mark ${ticket ?? "the ticket"} urgent${args.category ? ` and categorize it as ${human(String(args.category))}` : ""}`
          : TOOL_LABEL[action.tool] ?? action.tool;

  return (
    <div className="proposal">
      <p className="proposal-title">{title}</p>
      {ticket && (
        <p className="proposal-ticket">
          <Link href={`/tickets/${encodeURIComponent(ticket)}`}>{ticket}</Link>
          {review && <span>{review.subject}</span>}
        </p>
      )}
      {action.tool === "update_ticket" && fields.length > 0 && (
        <dl className="proposal-diff">
          {fields.map((field) => (
            <div key={field}>
              <dt>{human(field)}</dt>
              <dd>
                {review && <>
                  <span className="muted">{human(review[field])}</span>
                  <ArrowRight size={15} aria-label="changes to" />
                </>}
                <strong>{human(String(args[field]))}</strong>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {action.tool === "create_task" && (
        <dl className="proposal-diff">
          <div><dt>Task</dt><dd>{String(args.title ?? "")}</dd></div>
          <div><dt>Assignee</dt><dd>{String(args.assignee ?? "Unassigned")}</dd></div>
        </dl>
      )}
      {action.tool === "send_reply" && (
        <>
          <blockquote className="proposal-reply">{String(args.body ?? "")}</blockquote>
          <p className="proposal-note">Demo outbox only. No email is sent.</p>
        </>
      )}
    </div>
  );
}
