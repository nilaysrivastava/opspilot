"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Empty, SkeletonRows } from "@/components/Empty";
import { RunCard } from "@/components/RunCard";
import { api } from "@/lib/api";
import { useData } from "@/lib/use-data";
import { useDecide } from "@/lib/use-decide";

export default function RunPage() {
  const { id } = useParams<{ id: string }>();
  const { data: run, error, setData } = useData(() => api.run(id), [id]);
  const { busy, approve, reject } = useDecide((r) => setData(r));
  const tickets = [
    ...new Set((run?.actions ?? []).map((a) => a.args.ticket_id).filter((v): v is string => typeof v === "string")),
  ];

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/runs">History</Link>
        <ChevronRight size={14} aria-hidden />
        <span className="mono">#{id}</span>
      </nav>
      {error ? (
        <Empty title={`There's no request #${id}`}>
          <Link href="/runs" className="link">
            Back to history
          </Link>
        </Empty>
      ) : !run ? (
        <SkeletonRows />
      ) : (
        <div className="read" style={{ maxWidth: 820 }}>
          <RunCard run={run} busy={busy} onApprove={approve} onReject={reject} headingLevel="h1" />
          {tickets.length > 0 && (
            <p className="small muted" style={{ marginTop: 24, paddingTop: 16, borderTop: "1px solid var(--rule)" }}>
              Ticket{tickets.length > 1 ? "s" : ""}:{" "}
              {tickets.map((t) => (
                <Link key={t} href={`/tickets/${t}`} className="link mono" style={{ marginRight: 12 }}>
                  {t}
                </Link>
              ))}
            </p>
          )}
        </div>
      )}
    </>
  );
}
