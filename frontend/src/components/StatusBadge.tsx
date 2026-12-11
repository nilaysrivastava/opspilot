const TONE: Record<string, string> = {
  executed: "ok",
  approved: "ok",
  completed: "ok",
  pending_approval: "warn",
  awaiting_approval: "warn",
  needs_clarification: "warn",
  rejected: "muted",
  skipped: "muted",
  refused: "bad",
  failed: "bad",
};

export function StatusBadge({ value }: { value: string }) {
  return <span className={`badge badge-${TONE[value] ?? "muted"}`}>{value.replace(/_/g, " ")}</span>;
}
