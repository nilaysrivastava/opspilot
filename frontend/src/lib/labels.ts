/** Plain-language labels used across the app. */

export const TOOL_LABEL: Record<string, string> = {
  search_tickets: "Search tickets",
  get_ticket: "Read the ticket",
  classify_ticket: "Work out category and priority",
  draft_reply: "Draft a reply",
  create_task: "Create a follow-up task",
  update_ticket: "Update the ticket",
  send_reply: "Send the reply",
};

const STATE: Record<string, [string, string]> = {
  executed: ["Done", "ok"],
  approved: ["Approved", "ok"],
  completed: ["Done", "ok"],
  pending_approval: ["Waiting for you", "warn"],
  awaiting_approval: ["Needs your approval", "warn"],
  needs_clarification: ["Needs more detail", "warn"],
  rejected: ["Rejected", ""],
  partially_applied: ["Partially applied", "warn"],
  skipped: ["Skipped", ""],
  refused: ["Declined", "bad"],
  failed: ["Failed", "bad"],
  open: ["Open", "info"],
  pending: ["Pending", "warn"],
  resolved: ["Resolved", "ok"],
  closed: ["Closed", ""],
  urgent: ["Urgent", "bad"],
  high: ["High", "accent"],
  medium: ["Medium", "info"],
  low: ["Low", ""],
};

export function stateLabel(value: string): [string, string] {
  return STATE[value] ?? [value.replace(/_/g, " "), ""];
}

export const INTENT_LABEL: Record<string, string> = {
  triage_ticket: "triage",
  draft_reply: "reply",
  create_task: "new task",
  close_ticket: "close",
  escalate_ticket: "escalate",
  search_tickets: "search",
  out_of_scope: "out of scope",
};

export const pretty = (s?: string | null) => (s ? s.replace(/_/g, " ") : "");
