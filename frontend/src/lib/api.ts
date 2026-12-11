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
  review?: {
    subject: string;
    customer: string;
    status: string;
    priority: string | null;
    category: string | null;
  } | null;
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
  created_at?: string;
}

export interface Task {
  id: number;
  title: string;
  ticket_id?: string | null;
  assignee: string | null;
}

export interface ReplyRec {
  id: number;
  ticket_id?: string;
  body: string;
  created_at?: string;
}

export interface TicketDetail {
  ticket: Ticket;
  runs: Run[];
  tasks: Task[];
  replies: ReplyRec[];
}

export interface Stats {
  tickets: Record<string, number>;
  urgent_open: number;
  pending_approvals: number;
  runs: number;
  tasks: number;
  replies: number;
}

export interface Health {
  ok: boolean;
  planner: string;
  transport: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, detail || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export const api = {
  session: () => req<Health>("/api/demo/session", { method: "POST" }),
  stats: () => req<Stats>("/api/stats"),
  tickets: (filters: Record<string, string> = {}) =>
    req<Ticket[]>(`/api/tickets?${new URLSearchParams(filters)}`),
  ticket: (id: string) => req<TicketDetail>(`/api/tickets/${encodeURIComponent(id)}`),
  tasks: () => req<Task[]>("/api/tasks"),
  replies: () => req<ReplyRec[]>("/api/replies"),
  runs: () => req<Run[]>("/api/runs"),
  run: (id: number | string) => req<Run>(`/api/runs/${id}`),
  approvals: () => req<Action[]>("/api/approvals"),
  createRun: (instruction: string) =>
    req<Run>("/api/runs", { method: "POST", body: JSON.stringify({ instruction }) }),
  approve: (id: number) => req<Run>(`/api/actions/${id}/approve`, { method: "POST" }),
  reject: (id: number) => req<Run>(`/api/actions/${id}/reject`, { method: "POST" }),
  reset: () => req<{ ok: boolean }>("/api/demo/reset", { method: "POST" }),
};

export function timeAgo(iso?: string): string {
  if (!iso) return "";
  const hasZone = /Z$|[+-]\d\d:\d\d$/.test(iso);
  const t = new Date(hasZone ? iso : `${iso}Z`).getTime();
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof TypeError) return "Can't reach the API. It may be waking up - try again in a moment.";
  return e instanceof Error ? e.message : String(e);
}
