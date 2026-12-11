"use client";

import { Inbox, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Empty, SkeletonRows } from "@/components/Empty";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { useData } from "@/lib/use-data";

const STATUSES = ["all", "open", "pending", "resolved", "closed"];

function TicketsView() {
  const router = useRouter();
  const params = useSearchParams();
  const status = params.get("status") ?? "all";
  const priority = params.get("priority");
  const [q, setQ] = useState("");
  const { data: tickets, error } = useData(api.tickets);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (tickets ?? []).filter(
      (t) =>
        (status === "all" || t.status === status) &&
        (!priority || t.priority === priority) &&
        (!needle || `${t.id} ${t.subject} ${t.customer}`.toLowerCase().includes(needle)),
    );
  }, [tickets, status, priority, q]);

  const setFilter = (s: string) => {
    const p = new URLSearchParams(params.toString());
    if (s === "all") p.delete("status");
    else p.set("status", s);
    p.delete("priority");
    router.replace(`/tickets${p.size ? `?${p}` : ""}`);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tickets</h1>
          <p>Synthetic support queue. Open a ticket to run the agent on it and see its full history.</p>
        </div>
      </div>
      <section className="card">
        <div className="card-head" style={{ flexWrap: "wrap" }}>
          <div className="row" role="group" aria-label="Filter by status" style={{ gap: 6 }}>
            {STATUSES.map((s) => (
              <button key={s} className="chip" aria-pressed={status === s && !priority} onClick={() => setFilter(s)}>
                {s}
              </button>
            ))}
            {priority && (
              <button className="chip" aria-pressed onClick={() => setFilter(status)}>
                priority: {priority} ×
              </button>
            )}
          </div>
          <label className="row" style={{ gap: 8, minWidth: 220, flex: "0 1 280px" }}>
            <Search size={16} className="subtle" aria-hidden />
            <span className="sr-only">Search tickets</span>
            <input className="input" placeholder="Search id, subject, customer" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {error && <div className="banner bad" style={{ margin: 18 }}>{error}</div>}
        {!tickets ? (
          <SkeletonRows rows={6} />
        ) : rows.length === 0 ? (
          <Empty icon={Inbox} title="No tickets match these filters" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Subject</th>
                  <th>Customer</th>
                  <th>Status</th>
                  <th>Category</th>
                  <th>Priority</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr
                    key={t.id}
                    className="clickable"
                    tabIndex={0}
                    onClick={() => router.push(`/tickets/${t.id}`)}
                    onKeyDown={(e) => e.key === "Enter" && router.push(`/tickets/${t.id}`)}
                  >
                    <td className="mono">{t.id}</td>
                    <td>{t.subject}</td>
                    <td className="muted">{t.customer}</td>
                    <td><StatusBadge value={t.status} /></td>
                    <td className="muted">{t.category?.replace("_", " ") ?? "–"}</td>
                    <td>{t.priority ? <StatusBadge value={t.priority} plain /> : <span className="subtle">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default function Tickets() {
  return (
    <Suspense fallback={<SkeletonRows rows={6} />}>
      <TicketsView />
    </Suspense>
  );
}
