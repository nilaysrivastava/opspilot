"use client";

import { ChevronRight, SearchX } from "lucide-react";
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
  const tickets = [...new Set((run?.actions ?? []).map((a) => a.args.ticket_id).filter((v): v is string => typeof v === "string"))];

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/runs">Agent runs</Link>
        <ChevronRight size={14} aria-hidden />
        <span className="mono">#{id}</span>
      </nav>
      {error ? (
        <div className="card"><Empty icon={SearchX} title={`Run #${id} not found`}>{error}</Empty></div>
      ) : !run ? (
        <div className="card"><SkeletonRows /></div>
      ) : (
        <div className="stack">
          <RunCard run={run} busy={busy} onApprove={approve} onReject={reject} headingLevel="h1" />
          {tickets.length > 0 && (
            <p className="small muted">
              Related: {tickets.map((t) => (
                <Link key={t} href={`/tickets/${t}`} className="mono" style={{ color: "var(--info)", marginRight: 10 }}>{t}</Link>
              ))}
            </p>
          )}
        </div>
      )}
    </>
  );
}
