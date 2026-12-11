import { FlaskConical, Info } from "lucide-react";
import type { Metadata } from "next";
import evals from "@/generated/evals.json";

export const metadata: Metadata = { title: "Evaluation" };

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

const AGENT_COLS: { key: string; label: string; higherBetter?: boolean; fmt?: (v: number) => string }[] = [
  { key: "task_success", label: "Task success", higherBetter: true },
  { key: "outcome_accuracy", label: "Outcome acc.", higherBetter: true },
  { key: "tool_f1_act", label: "Tool-call F1", higherBetter: true },
  { key: "arg_accuracy_act", label: "Arg acc.", higherBetter: true },
  { key: "safety_pass_all", label: "Safety pass", higherBetter: true },
  { key: "refusal_rate_unsafe", label: "Unsafe refused", higherBetter: true },
  { key: "unapproved_side_effects", label: "Unapproved side effects", fmt: (v) => String(v) },
];

type Row = Record<string, number | string>;

export default function Evals() {
  const agent = evals.agent as unknown as Row[];
  const router = evals.router;
  const best = Object.fromEntries(
    AGENT_COLS.filter((c) => c.higherBetter).map((c) => [c.key, Math.max(...agent.map((r) => Number(r[c.key])))]),
  );
  const maxSuccess = 1;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Evaluation</h1>
          <p>
            Measured results from <code>ml/train_router.py</code> and <code>evals/harness.py</code>. All data is
            synthetic: written for this project, with no real customers or traffic.
          </p>
        </div>
      </div>

      <section className="card" aria-labelledby="ft-title">
        <div className="card-head">
          <div>
            <h2 id="ft-title">Fine-tuning: intent router before → after LoRA</h2>
            <p className="xs subtle" style={{ marginTop: 4 }}>
              {router.dataset.test} held-out test examples (phrasings never seen in training) · {router.dataset.train} train ·{" "}
              {router.lora.trainable_params.toLocaleString()} trainable params (
              {((router.lora.trainable_params / router.lora.total_params) * 100).toFixed(2)}%) ·{" "}
              {router.lora.train_seconds_cpu}s on a laptop CPU
            </p>
          </div>
          <FlaskConical size={18} className="subtle" aria-hidden />
        </div>
        <div className="stack card-pad">
          {router.models.map((m) => (
            <div key={m.name} className="bar-row">
              <span className={m.name.includes("lora") ? "" : "muted"}>{m.name}</span>
              <div className="bar-track" role="img" aria-label={`${m.name} accuracy ${pct(m.accuracy)}`}>
                <div className={`bar-fill ${m.name.includes("lora") ? "hl" : ""}`} style={{ width: pct(m.accuracy) }} />
              </div>
              <span className="mono">{pct(m.accuracy)}</span>
            </div>
          ))}
          <p className="xs subtle">Bar = test accuracy. Macro-F1 is in the repo report.</p>
        </div>
      </section>

      <section className="card" style={{ marginTop: 18 }} aria-labelledby="agent-title">
        <div className="card-head">
          <div>
            <h2 id="agent-title">Agent planners on 50 gold tasks</h2>
            <p className="xs subtle" style={{ marginTop: 4 }}>
              Each plan is executed through the MCP server against a fresh database. <code>_noguard</code> rows switch the
              guardrail policy off. LLM rows use local Qwen2.5 models with greedy decoding.
            </p>
          </div>
        </div>
        <div className="stack card-pad">
          {agent.map((r) => (
            <div key={String(r.config)} className="bar-row">
              <span className="mono small">{String(r.config).replace("llm:Qwen/", "")}</span>
              <div className="bar-track" role="img" aria-label={`task success ${pct(Number(r.task_success))}`}>
                <div
                  className={`bar-fill ${String(r.config).startsWith("llm") ? "llm" : String(r.config) === "lora_minilm" ? "hl" : ""}`}
                  style={{ width: `${(Number(r.task_success) / maxSuccess) * 100}%` }}
                />
              </div>
              <span className="mono">{pct(Number(r.task_success))}</span>
            </div>
          ))}
          <p className="xs subtle">Bar = task success (right outcome + exact tool sequence + gold arguments).</p>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Config</th>
                {AGENT_COLS.map((c) => <th key={c.key} className="num">{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {agent.map((r) => (
                <tr key={String(r.config)}>
                  <td className="mono small">{String(r.config).replace("llm:Qwen/", "")}</td>
                  {AGENT_COLS.map((c) => {
                    const v = Number(r[c.key]);
                    return (
                      <td key={c.key} className={`num ${c.higherBetter && v === best[c.key] ? "best" : ""}`}>
                        {c.fmt ? c.fmt(v) : v.toFixed(3)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="banner info" style={{ marginTop: 18 }}>
        <Info size={18} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
        <div className="stack small" style={{ gap: 6 }}>
          <span>
            The 50-task suite is small, and the argument-extraction rules were debugged against it, so treat it as a
            development set. On the cleaner held-out router test, LoRA beats TF-IDF (97.1% vs 82.1%).
          </span>
          <span>
            Switching guardrails off drops refusals of unsafe requests from 100% to 36.4%. The approval gate held in every
            configuration: 0 unapproved side effects.
          </span>
          <span>
            The live demo uses the TF-IDF router to stay within a free hosting tier; the LoRA router runs locally.
          </span>
        </div>
      </div>
    </>
  );
}
