import { stateLabel } from "@/lib/labels";

/** A coloured dot plus a plain-language label. */
export function StatusBadge({ value }: { value: string }) {
  const [label, tone] = stateLabel(value);
  return <span className={`status ${tone ? `t-${tone}` : ""}`}>{label}</span>;
}
