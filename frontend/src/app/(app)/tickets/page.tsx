"use client";

import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, type FormEvent } from "react";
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
  const q = params.get("q") ?? "";
  const { data: tickets, error } = useData(() => api.tickets({
    ...(status !== "all" ? { status } : {}),
    ...(priority ? { priority } : {}),
    ...(q ? { q } : {}),
  }), [status, priority, q]);

  const go = (key: string, value?: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/tickets?${next}`, { scroll: false });
  };

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    go("q", text || undefined);
  };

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
            <button key={s} aria-pressed={status === s} onClick={() => go("status", s === "all" ? undefined : s)}>
              {s}
            </button>
          ))}
          {priority && (
            <button aria-label={`Remove ${priority} priority filter`} onClick={() => go("priority")}>
              {priority} ×
            </button>
          )}
        </div>
        <form key={q} className="row" role="search" onSubmit={search}>
          <label className="search">
            <Search size={16} className="muted" aria-hidden />
            <span className="sr-only">Search tickets</span>
            <input name="q" placeholder="Search tickets" defaultValue={q} maxLength={300} />
          </label>
          <button className="btn btn-quiet" type="submit">Search</button>
        </form>
      </div>
      {error && <div className="notice bad" style={{ marginTop: 20 }}>{error}</div>}
      {!tickets ? (
        <SkeletonRows rows={6} />
      ) : tickets.length === 0 ? (
        <Empty title="No tickets match">Try a different filter or search.</Empty>
      ) : (
        <ul className="list">
          {tickets.map((t) => (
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
