"use client";

import { Activity } from "lucide-react";
import { useRouter } from "next/navigation";
import { Empty, SkeletonRows } from "@/components/Empty";
import { StatusBadge } from "@/components/StatusBadge";
import { api, timeAgo } from "@/lib/api";
import { useData } from "@/lib/use-data";

export default function Runs() {
  const router = useRouter();
  const { data: runs, error } = useData(api.runs);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Agent runs</h1>
          <p>Every instruction, the intent the router predicted, and what happened to each planned step.</p>
        </div>
      </div>
      {error && <div className="banner bad">{error}</div>}
      <section className="card">
        {!runs ? (
          <SkeletonRows rows={5} />
        ) : runs.length === 0 ? (
          <Empty icon={Activity} title="No runs yet">Start one from the console.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>#</th><th>Instruction</th><th>Intent</th><th>Steps</th><th>Status</th><th>When</th></tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="clickable" tabIndex={0}
                    onClick={() => router.push(`/runs/${r.id}`)}
                    onKeyDown={(e) => e.key === "Enter" && router.push(`/runs/${r.id}`)}>
                    <td className="mono subtle">{r.id}</td>
                    <td>{r.instruction}</td>
                    <td className="mono small muted">{r.intent ?? "–"}</td>
                    <td className="mono small">{r.actions.length}</td>
                    <td><StatusBadge value={r.status} /></td>
                    <td className="small subtle" style={{ whiteSpace: "nowrap" }}>{timeAgo(r.created_at)}</td>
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
