const TONE: Record<string, string> = {
  executed: "ok",
  approved: "ok",
  completed: "ok",
  resolved: "ok",
  closed: "muted",
  open: "info",
  pending: "warn",
  pending_approval: "warn",
  awaiting_approval: "warn",
  needs_clarification: "warn",
  rejected: "muted",
  skipped: "muted",
  refused: "bad",
  failed: "bad",
  urgent: "bad",
  high: "warn",
  medium: "info",
  low: "muted",
};

const LABEL: Record<string, string> = {
  pending_approval: "needs approval",
  awaiting_approval: "awaiting approval",
  needs_clarification: "needs clarification",
};

export function StatusBadge({ value, plain }: { value: string; plain?: boolean }) {
  return (
    <span className={`badge tone-${TONE[value] ?? "muted"}${plain ? " plain" : ""}`}>
      {LABEL[value] ?? value.replace(/_/g, " ")}
    </span>
  );
}
