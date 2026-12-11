export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type ActionState =
  | "executed"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "failed"
  | "skipped";

export interface Action {
  id: number;
  run_id?: number;
  seq: number;
  tool: string;
  args: Record<string, unknown>;
  side_effect: boolean;
  state: ActionState;
  result: Record<string, unknown> | null;
  error: string | null;
}

export interface Run {
  id: number;
  instruction: string;
  planner: string;
  intent: string | null;
  status: string;
  message: string | null;
  created_at: string;
  actions: Action[];
}

export interface Ticket {
  id: string;
  customer: string;
  subject: string;
  body: string;
  status: string;
  priority: string | null;
  category: string | null;
}

export interface Task {
  id: number;
  title: string;
  ticket_id: string | null;
  assignee: string | null;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

export const api = {
  health: () => req<{ ok: boolean; planner: string; transport: string }>("/api/health"),
  tickets: () => req<Ticket[]>("/api/tickets"),
  tasks: () => req<Task[]>("/api/tasks"),
  runs: () => req<Run[]>("/api/runs"),
  approvals: () => req<Action[]>("/api/approvals"),
  createRun: (instruction: string) =>
    req<Run>("/api/runs", { method: "POST", body: JSON.stringify({ instruction }) }),
  approve: (id: number) => req<Run>(`/api/actions/${id}/approve`, { method: "POST" }),
  reject: (id: number) => req<Run>(`/api/actions/${id}/reject`, { method: "POST" }),
};
