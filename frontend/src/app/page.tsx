"use client";

import { useCallback, useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { TicketTable } from "@/components/TicketTable";
import { ToolCallCard } from "@/components/ToolCallCard";
import { api, type Action, type Run, type Task, type Ticket } from "@/lib/api";

const EXAMPLES = [
  "Triage T-1006",
  "Reply to T-1003 and apologise for the lockout",
  "Escalate T-1002 to Ravi",
  "Find tickets about refunds",
  "Close all open tickets",
];

export default function Home() {
  const [instruction, setInstruction] = useState("");
  const [run, setRun] = useState<Run | null>(null);
  const [approvals, setApprovals] = useState<Action[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    () => Promise.all([api.approvals(), api.tickets(), api.tasks()]),
    [],
  );
  const refresh = useCallback(async () => {
    const [a, t, k] = await load();
    setApprovals(a);
    setTickets(t);
    setTasks(k);
  }, [load]);

  useEffect(() => {
    api
      .health()
      .then((h) => setInfo(`planner: ${h.planner} · tools via ${h.transport}`))
      .catch(() => setError("API not reachable. Start it with `make api`."));
    load()
      .then(([a, t, k]) => {
        setApprovals(a);
        setTickets(t);
        setTasks(k);
      })
      .catch(() => undefined);
  }, [load]);

  async function submit(text: string) {
    if (!text.trim()) return;
    setBusy(true);
    setError("");
    try {
      setRun(await api.createRun(text));
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function decide(id: number, approve: boolean) {
    setBusy(true);
    try {
      const updated = approve ? await api.approve(id) : await api.reject(id);
      if (run && updated.id === run.id) setRun(updated);
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wrap">
      <header className="top">
        <div>
          <h1>OpsPilot</h1>
          <p className="sub">Describe a support task. The agent plans tool calls over MCP; anything that changes data waits for your approval.</p>
        </div>
        <span className="info">{info}</span>
      </header>

      <section className="card">
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(instruction);
          }}
        >
          <input
            aria-label="Instruction"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="e.g. Triage T-1006, or Reply to T-1003 and apologise"
          />
          <button className="btn btn-primary" disabled={busy}>
            Run
          </button>
        </form>
        <div className="chips">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              className="chip"
              onClick={() => {
                setInstruction(ex);
                void submit(ex);
              }}
            >
              {ex}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
      </section>

      <div className="grid">
        <section>
          <h2>Latest run</h2>
          {!run && <p className="muted">No run yet.</p>}
          {run && (
            <div className="card">
              <div className="run-head">
                <strong>{run.instruction}</strong>
                <StatusBadge value={run.status} />
              </div>
              <p className="muted small">
                intent: {run.intent ?? "-"} · planner: {run.planner}
              </p>
              {run.message && <p>{run.message}</p>}
              {run.actions.map((a) => (
                <ToolCallCard
                  key={a.id}
                  action={a}
                  busy={busy}
                  onApprove={(id) => void decide(id, true)}
                  onReject={(id) => void decide(id, false)}
                />
              ))}
            </div>
          )}
        </section>
        <section>
          <h2>Approval queue ({approvals.length})</h2>
          {approvals.length === 0 && <p className="muted">Nothing waiting for approval.</p>}
          {approvals.map((a) => (
            <ToolCallCard
              key={a.id}
              action={a}
              busy={busy}
              onApprove={(id) => void decide(id, true)}
              onReject={(id) => void decide(id, false)}
            />
          ))}
        </section>
      </div>

      <section>
        <h2>Tickets</h2>
        <TicketTable tickets={tickets} />
      </section>
      <section>
        <h2>Tasks ({tasks.length})</h2>
        <ul className="tasks">
          {tasks.map((t) => (
            <li key={t.id}>
              {t.title} {t.ticket_id && <code>{t.ticket_id}</code>} {t.assignee && <em>· {t.assignee}</em>}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
