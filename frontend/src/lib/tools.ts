// Tool contracts generated from the shared Python package (`opspilot_tools`).
// Regenerate with `make schema`; a backend test fails if this copy drifts.
import schema from "@/generated/tools.json";

export interface ToolSpec {
  name: string;
  description: string;
  side_effect: boolean;
  input_schema: { properties?: Record<string, unknown>; required?: string[] };
}

export const TOOLS: ToolSpec[] = schema.tools as ToolSpec[];

const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

export function toolSpec(name: string): ToolSpec | undefined {
  return BY_NAME.get(name);
}

/** Unknown tools are treated as side-effecting, mirroring the backend's requires_approval. */
export function isSideEffect(name: string): boolean {
  return BY_NAME.get(name)?.side_effect ?? true;
}
