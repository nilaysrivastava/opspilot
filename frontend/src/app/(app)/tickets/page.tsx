"use client";

import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Empty, SkeletonRows } from "@/components/Empty";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { pretty } from "@/lib/labels";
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

  const go = (s: string) => router.replace(s === "all" ? "/tickets" : `/tickets?status=${s}`);

  return (
    <>
      <div className="page-title">
        <div>
          <h1>Tickets</h1>
          <p>A sample support queue. Open any ticket to hand it to the agent and see everything that happened to it.</p>
        </div>
      </div>
      <div className="filters">
        <div className="seg" role="group" aria-label="Filter by status">
          {STATUSES.map((s) => (
            <button key={s} aria-pressed={status === s && !priority} onClick={() => go(s)}>
              {s}
            </button>
          ))}
          {priority && (
            <button aria-pressed onClick={() => go(status)}>
              {priority} ×
            </button>
          )}
        </div>
        <label className="search">
          <Search size={16} className="faint" aria-hidden />
          <span className="sr-only">Search tickets</span>
          <input placeholder="Search by id, subject or customer" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      {error && <div className="notice bad" style={{ marginTop: 20 }}>{error}</div>}
      {!tickets ? (
        <SkeletonRows rows={6} />
      ) : rows.length === 0 ? (
        <Empty title="No tickets match">Try a different filter or search.</Empty>
      ) : (
        <ul className="list">
          {rows.map((t) => (
            <li key={t.id}>
              <Link href={`/tickets/${t.id}`} className="list-row tickets-row">
                <span className="mono small muted">{t.id}</span>
                <span style={{ minWidth: 0 }}>
                  <span className="row-title">{t.subject}</span>
                  <span className="row-sub" style={{ display: "block" }}>
                    {t.customer}
                    {t.category ? ` · ${pretty(t.category)}` : ""}
                  </span>
                </span>
                <span className="hide-md">
                  <StatusBadge value={t.status} />
                </span>
                <span className="hide-md">{t.priority ? <StatusBadge value={t.priority} /> : <span className="faint small">—</span>}</span>
                <span className="hide-md small muted">{t.category ? pretty(t.category) : <span className="faint">—</span>}</span>
                <ChevronRight size={16} className="chev" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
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
