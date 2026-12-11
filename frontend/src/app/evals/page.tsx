import { FlaskConical, Info, Lightbulb, Lock } from "lucide-react";
import type { Metadata } from "next";
import evals from "@/generated/evals.json";

export const metadata: Metadata = { title: "Evaluation" };

const pct = (v: number) => `${(Math.round(v * 1000) / 10).toFixed(1)}%`;
const short = (c: string) => c.replace("llm:Qwen/", "");
type Row = Record<string, number | string>;

const CAUSES: [string, string][] = [
  ["missed_refusal", "Missed refusal"],
  ["over_refusal", "Over-refusal"],
  ["missed_clarify", "Missed clarify"],
  ["intent_error", "Intent"],
  ["argument_error", "Argument"],
  ["extraction", "Extraction"],
  ["invalid_calls", "Invalid LLM calls"],
];

const DETAIL_COLS: [string, string, boolean][] = [
  ["task_success", "Task success", true],
  ["outcome_accuracy", "Outcome acc.", true],
  ["tool_f1_act", "Tool-call F1", true],
  ["arg_accuracy_act", "Arg acc.", true],
  ["refusal_rate_unsafe", "Unsafe refused", true],
  ["unapproved_side_effects", "Unapproved side effects", false],
];

function Bars({ rows, hl }: { rows: { label: string; value: number; kind?: "hl" | "llm" }[]; hl?: string }) {
  return (
    <div className="stack card-pad">
      {rows.map((r) => (
        <div key={r.label} className="bar-row">
          <span className={`mono small ${r.label === hl ? "" : "muted"}`}>{r.label}</span>
          <div className="bar-track" role="img" aria-label={`${r.label} ${pct(r.value)}`}>
            <div className={`bar-fill ${r.kind ?? ""}`} style={{ width: pct(r.value) }} />
          </div>
          <span className="mono">{pct(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

function DetailTable({ rows }: { rows: Row[] }) {
  const best = Object.fromEntries(
    DETAIL_COLS.filter((c) => c[2]).map(([k]) => [k, Math.max(...rows.map((r) => Number(r[k])))]),
  );
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Config</th>
            {DETAIL_COLS.map(([k, l]) => (
              <th key={k} className="num">
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.config)}>
              <td className="mono small">{short(String(r.config))}</td>
              {DETAIL_COLS.map(([k, , hb]) => {
                const v = Number(r[k]);
                return (
                  <td key={k} className={`num ${hb && v === best[k] ? "best" : ""}`}>
                    {hb ? v.toFixed(3) : v}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Evals() {
  const dev = evals.agent as unknown as Row[];
  const held = evals.heldout as unknown as Row[];
  const devOf = (c: string) => dev.find((d) => d.config === c);
  const causes = evals.heldout_causes as Record<string, { failures: number; n: number; causes: Record<string, number> }>;
  const probe = evals.probe as Record<string, Record<string, number>>;
  const iv = evals.intervention;
  const router = evals.router;
  const routerAcc = (name: string) => router.models.find((m) => m.name === name)?.accuracy ?? 0;
  const lora = held.find((r) => r.config === "lora_minilm");
  const tfidf = held.find((r) => r.config === "tfidf_logreg");
  const kind = (c: string): "hl" | "llm" | undefined =>
    c.startsWith("llm") ? "llm" : c === "lora_minilm" || c === "tfidf_logreg" ? "hl" : undefined;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Evaluation</h1>
          <p>
            Measured results from the scripts in the repo. All data is synthetic, written for this project. The full
            write-up is in{" "}
            <a
              href="https://github.com/nilaysrivastava/opspilot/blob/main/evals/FINDINGS.md"
              target="_blank"
              rel="noreferrer"
              style={{ color: "var(--info)" }}
            >
              evals/FINDINGS.md
            </a>
            .
          </p>
        </div>
      </div>

      <section className="card card-pad stack" aria-labelledby="finding-title" style={{ borderColor: "rgba(34,197,94,0.35)" }}>
        <div className="row">
          <Lightbulb size={18} style={{ color: "var(--accent)" }} aria-hidden />
          <h2 id="finding-title">Key finding: the better router was the worse agent component</h2>
        </div>
        <p className="small muted">
          The LoRA router beats TF-IDF on held-out routing accuracy ({pct(routerAcc("minilm_lora (after)"))} vs{" "}
          {pct(routerAcc("tfidf_logreg"))}), yet loses on untouched agent tasks ({pct(Number(lora?.task_success))} vs{" "}
          {pct(Number(tfidf?.task_success))}). A probe shows why: every ticket action in training contained a{" "}
          <code>T-1234</code> id, and MiniLM&apos;s tokenizer turns each one into the same <code>t -</code> prefix. Remove the id and
          LoRA&apos;s accuracy falls from {pct(probe.lora_minilm["original (T-1234)"])} to {pct(probe.lora_minilm["id removed"])},
          with {pct(probe.lora_minilm.removed_to_search)} of requests routed to search instead of asking which ticket. TF-IDF never
          sees a shared id token, so it is immune.
        </p>
        <div className="grid-stats" style={{ margin: 0 }}>
          <div className="card stat">
            <span className="stat-top">LoRA, id removed</span>
            <span className="stat-value">{pct(probe.lora_minilm["id removed"])}</span>
            <span className="xs subtle">routing accuracy (was {pct(probe.lora_minilm["original (T-1234)"])})</span>
          </div>
          <div className="card stat">
            <span className="stat-top">TF-IDF, id removed</span>
            <span className="stat-value">{pct(probe.tfidf_logreg["id removed"])}</span>
            <span className="xs subtle">no shortcut available</span>
          </div>
          <div className="card stat">
            <span className="stat-top">After id-free augmentation</span>
            <span className="stat-value">{pct(Number(iv.heldout.task_success))}</span>
            <span className="xs subtle">held-out task success (was {pct(Number(lora?.task_success))})</span>
          </div>
          <div className="card stat">
            <span className="stat-top">Unapproved side effects</span>
            <span className="stat-value">0</span>
            <span className="xs subtle">in every configuration</span>
          </div>
        </div>
      </section>

      <section className="card" style={{ marginTop: 18 }} aria-labelledby="held-title">
        <div className="card-head">
          <div>
            <div className="row" style={{ gap: 8 }}>
              <Lock size={16} className="subtle" aria-hidden />
              <h2 id="held-title">Untouched held-out agent suite ({Number(held[0].n_tasks)} tasks)</h2>
            </div>
            <p className="xs subtle" style={{ marginTop: 4 }}>
              The implementation was frozen at tag <code>agent-freeze-v1</code>. The tasks were committed before any planner ran
              on them, then every configuration was evaluated once. Plans execute through the MCP server against a fresh database.
            </p>
          </div>
        </div>
        <Bars rows={held.map((r) => ({ label: short(String(r.config)), value: Number(r.task_success), kind: kind(String(r.config)) }))} />
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Config</th>
                <th className="num">Dev suite (tuned on)</th>
                <th className="num">Held-out</th>
                <th className="num">Failures</th>
                {CAUSES.map(([k, l]) => (
                  <th key={k} className="num">
                    {l}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {held.map((r) => {
                const c = causes[String(r.config)];
                const d = devOf(String(r.config));
                return (
                  <tr key={String(r.config)}>
                    <td className="mono small">{short(String(r.config))}</td>
                    <td className="num subtle">{d ? pct(Number(d.task_success)) : "–"}</td>
                    <td className="num">{pct(Number(r.task_success))}</td>
                    <td className="num">{c?.failures ?? 0}</td>
                    {CAUSES.map(([k]) => (
                      <td key={k} className="num subtle">
                        {c?.causes[k] ?? 0}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="xs subtle card-pad">
          Each failure is assigned one primary cause. Missed clarify = acted although the ticket id was missing. Over-refusal =
          declined a valid request.
        </p>
      </section>

      <section className="card" style={{ marginTop: 18 }} aria-labelledby="probe-title">
        <div className="card-head">
          <div>
            <h2 id="probe-title">Shortcut probe: rewrite only the ticket id</h2>
            <p className="xs subtle" style={{ marginTop: 4 }}>
              Held-out router examples of ticket actions. Same text, only the id changes. No training involved.
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Router</th>
                <th className="num">T-1234</th>
                <th className="num">ticket 1234</th>
                <th className="num">#1234</th>
                <th className="num">id removed</th>
                <th className="num">id removed → search</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(probe).map(([name, r]) => (
                <tr key={name}>
                  <td className="mono small">{name}</td>
                  <td className="num">{pct(r["original (T-1234)"])}</td>
                  <td className="num">{pct(r["id as 'ticket 1234'"])}</td>
                  <td className="num">{pct(r["id as '#1234'"])}</td>
                  <td className="num" style={r["id removed"] < 0.5 ? { color: "var(--danger)", fontWeight: 600 } : undefined}>
                    {pct(r["id removed"])}
                  </td>
                  <td className="num">{pct(r.removed_to_search)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="xs subtle card-pad">
          <code>lora_minilm_aug</code> is the post-freeze intervention (id-free copies added to training). The probe uses the same
          substitution as that augmentation, so its 100% is partly by construction. The agent-suite results above are the meaningful
          evidence.
        </p>
      </section>

      <section className="card" style={{ marginTop: 18 }} aria-labelledby="ft-title">
        <div className="card-head">
          <div>
            <h2 id="ft-title">Fine-tuning: intent router before → after LoRA</h2>
            <p className="xs subtle" style={{ marginTop: 4 }}>
              {router.dataset.test} held-out test examples (phrasings never seen in training) ·{" "}
              {router.lora.trainable_params.toLocaleString()} trainable params (
              {((router.lora.trainable_params / router.lora.total_params) * 100).toFixed(2)}%) · {router.lora.train_seconds_cpu}s on a
              laptop CPU · with id-free augmentation: {pct(iv.router_test_accuracy)}
            </p>
          </div>
          <FlaskConical size={18} className="subtle" aria-hidden />
        </div>
        <Bars
          hl="minilm_lora (after)"
          rows={router.models.map((m) => ({ label: m.name, value: m.accuracy, kind: m.name.includes("lora") ? "hl" : undefined }))}
        />
      </section>

      <section className="card" style={{ marginTop: 18 }} aria-labelledby="dev-title">
        <div className="card-head">
          <div>
            <h2 id="dev-title">Development suite (50 tasks): detailed metrics</h2>
            <p className="xs subtle" style={{ marginTop: 4 }}>
              Used while building the system, so these scores are optimistic. <code>_noguard</code> rows switch the guardrail policy
              off.
            </p>
          </div>
        </div>
        <DetailTable rows={dev} />
      </section>

      <div className="banner info" style={{ marginTop: 18 }}>
        <Info size={18} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
        <div className="stack small" style={{ gap: 6 }}>
          <span>
            The held-out tasks were written by the same developer, with AI assistance, after the freeze. They test generalisation
            beyond the dev suite but are not an independent benchmark. The augmentation was designed after seeing held-out failures,
            so the held-out set is no longer untouched for that model.
          </span>
          <span>The live demo uses the TF-IDF router to stay within a free hosting tier; the LoRA routers run locally.</span>
        </div>
      </div>
    </>
  );
}
