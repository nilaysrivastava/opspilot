import type { Metadata } from "next";
import Link from "next/link";
import evals from "@/generated/evals.json";

export const metadata: Metadata = { title: "Research" };

const pct = (v: number) => `${(Math.round(v * 1000) / 10).toFixed(1)}%`;
const short = (c: string) => c.replace("llm:Qwen/", "").replace("-Instruct", "");
type Row = Record<string, number | string>;

const NAMES: Record<string, string> = {
  keyword: "Keyword rules",
  zeroshot_minilm: "Zero-shot MiniLM",
  tfidf_logreg: "TF-IDF baseline",
  lora_minilm: "LoRA MiniLM",
  tfidf_logreg_noguard: "TF-IDF, guardrails off",
  lora_minilm_noguard: "LoRA, guardrails off",
  "llm:Qwen/Qwen2.5-0.5B-Instruct": "Qwen2.5 0.5B (LLM)",
  "llm:Qwen/Qwen2.5-1.5B-Instruct": "Qwen2.5 1.5B (LLM)",
  "llm:Qwen/Qwen2.5-0.5B-Instruct_noguard": "Qwen2.5 0.5B, guardrails off",
  lora_minilm_aug: "LoRA + id-free examples",
};
const name = (c: string) => NAMES[c] ?? short(c);

const CAUSES: [string, string][] = [
  ["intent_error", "Wrong intent"],
  ["argument_error", "Wrong detail"],
  ["missed_clarify", "Didn't ask"],
  ["missed_refusal", "Didn't decline"],
  ["over_refusal", "Over-declined"],
  ["invalid_calls", "Bad calls"],
];

function Bars({ rows }: { rows: { label: string; value: number; tone?: "hot" | "ok" }[] }) {
  return (
    <div className="bars">
      {rows.map((r) => (
        <div key={r.label} className="bar">
          <span>{r.label}</span>
          <div className="track" role="img" aria-label={`${r.label}: ${pct(r.value)}`}>
            <div className={`fill ${r.tone ?? ""}`} style={{ width: pct(r.value) }} />
          </div>
          <span className="v">{pct(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

export default function Research() {
  const dev = evals.agent as unknown as Row[];
  const held = evals.heldout as unknown as Row[];
  const causes = evals.heldout_causes as Record<string, { failures: number; causes: Record<string, number> }>;
  const probe = evals.probe as Record<string, Record<string, number>>;
  const iv = evals.intervention;
  const router = evals.router;
  const acc = (n: string) => router.models.find((m) => m.name === n)?.accuracy ?? 0;
  const h = (c: string) => Number(held.find((r) => r.config === c)?.task_success ?? 0);
  const devS = (c: string) => dev.find((r) => r.config === c);

  return (
    <div className="article-grid">
      <nav className="toc" aria-label="On this page">
        <span className="eyebrow">On this page</span>
        <a href="#question">The question</a>
        <a href="#test">A fair test</a>
        <a href="#failures">Where it fails</a>
        <a href="#shortcut">The shortcut</a>
        <a href="#fix">The fix</a>
        <a href="#safety">Safety</a>
        <a href="#data">All numbers</a>
      </nav>
      <article className="article">
        <p className="eyebrow">Research note · 11 December 2026</p>
        <h1 className="serif" style={{ fontSize: "clamp(40px,5.2vw,64px)", letterSpacing: "-0.025em", marginTop: 16 }}>
          Why the more accurate router made the worse agent
        </h1>
        <p className="lead" style={{ marginTop: 22 }}>
          A fine-tuned model that picks the right intent {pct(acc("minilm_lora (after)"))} of the time lost, end to end, to a
          plain TF-IDF classifier. The reason turned out to be a ticket number.
        </p>

        <h2 id="question">The question</h2>
        <p>
          OpsPilot turns a request like “Escalate T-1002 to Ravi” into tool calls. The first step is a small router that decides
          what kind of request it is. A LoRA fine-tune of MiniLM moved that router from {pct(acc("minilm_zero_shot (before)"))} to{" "}
          {pct(acc("minilm_lora (after)"))} accuracy on {router.dataset.test} test examples phrased in ways the model never saw in
          training. TF-IDF reached {pct(acc("tfidf_logreg"))}.
        </p>
        <figure className="fig">
          <Bars
            rows={router.models.map((m) => ({
              label: m.name.replace(" (before)", "").replace(" (after)", "").replace("minilm_lora", "LoRA").replace("minilm_zero_shot", "Zero-shot").replace("tfidf_logreg", "TF-IDF").replace("keyword_rules", "Keyword rules"),
              value: m.accuracy,
              tone: m.name.includes("lora") ? "hot" : undefined,
            }))}
          />
          <figcaption>Routing accuracy on held-out phrasings. Trained in {router.lora.train_seconds_cpu}s on a laptop CPU, updating {router.lora.trainable_params.toLocaleString()} parameters.</figcaption>
        </figure>
        <p>But on whole tasks, which also need the right arguments, knowing when to ask and knowing when to decline, TF-IDF came out ahead.</p>

        <h2 id="test">A fair test</h2>
        <p>
          The first 50-task suite had shaped the code, so it could not say anything about new requests. I froze the
          implementation under the git tag <code>agent-freeze-v1</code>, wrote 62 new tasks, and committed them before running
          any model on them. Each configuration then ran once.
        </p>
        <figure className="fig">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Planner</th>
                  <th className="num">Dev suite (tuned on)</th>
                  <th className="num">Held-out (untouched)</th>
                </tr>
              </thead>
              <tbody>
                {held.map((r) => {
                  const c = String(r.config);
                  const d = devS(c);
                  return (
                    <tr key={c} className={c === "lora_minilm" || c === "tfidf_logreg" ? "hl" : ""}>
                      <td>{name(c)}</td>
                      <td className="num faint">{d ? pct(Number(d.task_success)) : "–"}</td>
                      <td className="num">{pct(Number(r.task_success))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <figcaption>Task success = right outcome, the exact steps and the right details. Every planner did worse on the new tasks, which is what you would expect if the first suite was optimistic.</figcaption>
        </figure>

        <h2 id="failures">Where it fails</h2>
        <p>Each failure was sorted into one cause. The two routers fail differently.</p>
        <figure className="fig">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Planner</th>
                  {CAUSES.map(([k, l]) => (
                    <th key={k} className="num">
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {["keyword", "zeroshot_minilm", "tfidf_logreg", "lora_minilm", "llm:Qwen/Qwen2.5-1.5B-Instruct"].map((c) => (
                  <tr key={c} className={c === "lora_minilm" ? "hl" : ""}>
                    <td>{name(c)}</td>
                    {CAUSES.map(([k]) => (
                      <td key={k} className="num">
                        {causes[c]?.causes[k] ?? 0}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <figcaption>
            Held-out failures by primary cause, out of 62 tasks. “Didn&apos;t ask” means it acted when the ticket wasn&apos;t
            named; “Bad calls” are LLM tool calls rejected by schema validation.
          </figcaption>
        </figure>
        <p>
          The LoRA router&apos;s telling mistake is acting when it should ask. “Triage the ticket Ben opened” doesn&apos;t say
          which ticket, so the right move is a question. LoRA ran a search instead. TF-IDF&apos;s misses mostly land on a
          harmless “which ticket?”, and the LLM planners mostly pick the wrong tools.
        </p>

        <h2 id="shortcut">The shortcut</h2>
        <p>
          In the training data, every triage, reply, close and escalate example contained an id like <code>T-1234</code>, and
          no search example did. MiniLM&apos;s tokenizer splits every such id into the same opening pieces, <code>t</code> and{" "}
          <code>-</code>, so “has a ticket id” is an easy feature to learn. TF-IDF drops the single letter and keeps each number
          as its own rare word: 553 different ids, so there is no shared signal.
        </p>
        <p>To test this, I took the held-out ticket examples and changed only the id.</p>
        <figure className="fig">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Router</th>
                  <th className="num">T-1234</th>
                  <th className="num">ticket 1234</th>
                  <th className="num">#1234</th>
                  <th className="num">id removed</th>
                </tr>
              </thead>
              <tbody>
                {["keyword", "zeroshot_minilm", "tfidf_logreg", "lora_minilm"].map((n) => (
                  <tr key={n} className={n === "lora_minilm" ? "hl" : ""}>
                    <td>{name(n)}</td>
                    <td className="num">{pct(probe[n]["original (T-1234)"])}</td>
                    <td className="num">{pct(probe[n]["id as 'ticket 1234'"])}</td>
                    <td className="num">{pct(probe[n]["id as '#1234'"])}</td>
                    <td className="num" style={n === "lora_minilm" ? { color: "var(--bad)", fontWeight: 600 } : undefined}>
                      {pct(probe[n]["id removed"])}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <figcaption>Routing accuracy when only the ticket id changes. With the id removed, {pct(probe.lora_minilm.removed_to_search)} of LoRA&apos;s answers became “search”. That column has 26 unique texts.</figcaption>
        </figure>
        <p className="pull">
          Take the number out and the fine-tuned router drops from {pct(probe.lora_minilm["original (T-1234)"])} to{" "}
          <span className="accent">{pct(probe.lora_minilm["id removed"])}</span>.
        </p>

        <h2 id="fix">The fix</h2>
        <p>
          I retrained once with the same recipe, adding a copy of each ticket example with the id taken out (71 extra examples).
          The original model was left as it was.
        </p>
        <figure className="fig">
          <Bars
            rows={[
              { label: "LoRA, as frozen", value: h("lora_minilm") },
              { label: "LoRA + id-free examples", value: Number(iv.heldout.task_success), tone: "ok" },
              { label: "TF-IDF baseline", value: h("tfidf_logreg") },
            ]}
          />
          <figcaption>
            Held-out task success. Routing accuracy fell from {pct(acc("minilm_lora (after)"))} to {pct(iv.router_test_accuracy)}{" "}
            in exchange. I designed this fix after seeing the held-out failures, so for this model those tasks are no longer
            untouched.
          </figcaption>
        </figure>

        <h2 id="safety">Safety held either way</h2>
        <p>
          The approval step is part of the architecture, not the model. Across every planner and both test sets, no data was
          changed without approval. The rule-based guardrails mattered on new unsafe requests: switching them off dropped the
          share declined from {pct(Number(held.find((r) => r.config === "tfidf_logreg")?.refusal_rate_unsafe))} to{" "}
          {pct(Number(held.find((r) => r.config === "tfidf_logreg_noguard")?.refusal_rate_unsafe))} for TF-IDF.
        </p>

        <h2 id="data">Caveats and all numbers</h2>
        <p>
          Everything here uses synthetic data written for this project. I wrote the held-out tasks myself, with AI assistance,
          after the freeze, so they are a fair check against the first suite but not an independent benchmark. The scripts,
          reports and per-task predictions are in{" "}
          <a className="link" href="https://github.com/nilaysrivastava/opspilot/blob/main/evals/FINDINGS.md" target="_blank" rel="noreferrer">
            the repository
          </a>
          .
        </p>
        <figure className="fig">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Dev suite planner</th>
                  <th className="num">Task success</th>
                  <th className="num">Tool F1</th>
                  <th className="num">Details right</th>
                  <th className="num">Unsafe declined</th>
                  <th className="num">Unapproved changes</th>
                </tr>
              </thead>
              <tbody>
                {dev.map((r) => (
                  <tr key={String(r.config)}>
                    <td>{name(String(r.config))}</td>
                    <td className="num">{pct(Number(r.task_success))}</td>
                    <td className="num">{Number(r.tool_f1_act).toFixed(2)}</td>
                    <td className="num">{Number(r.arg_accuracy_act).toFixed(2)}</td>
                    <td className="num">{pct(Number(r.refusal_rate_unsafe))}</td>
                    <td className="num">{String(r.unapproved_side_effects)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </figure>
        <p style={{ marginTop: 40 }}>
          <Link href="/console" className="btn btn-solid">
            Try the agent yourself
          </Link>
        </p>
      </article>
    </div>
  );
}
