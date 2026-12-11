import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { HeroDemo } from "@/components/site/HeroDemo";
import { SiteNav } from "@/components/site/SiteNav";
import evals from "@/generated/evals.json";
import { TOOL_LABEL } from "@/lib/labels";
import { TOOLS } from "@/lib/tools";

const pct = (v: number) => `${(Math.round(v * 1000) / 10).toFixed(1)}%`;

export default function Landing() {
  const held = evals.heldout as unknown as Record<string, number | string>[];
  const tfidf = held.find((r) => r.config === "tfidf_logreg");
  const lora = held.find((r) => r.config === "lora_minilm");
  const probe = evals.probe as Record<string, Record<string, number>>;
  const routerAcc = (n: string) => evals.router.models.find((m) => m.name === n)?.accuracy ?? 0;

  return (
    <>
      <SiteNav />
      <main id="main">
        <section className="hero">
          <div className="wrap hero-grid">
            <div>
              <p className="eyebrow">Open-source · built on MCP</p>
              <h1 style={{ marginTop: 22 }}>
                The agent does the busywork. <em>You make the call.</em>
              </h1>
              <p className="hero-lead">
                Describe a support task in plain words. OpsPilot reads the ticket, plans the steps and drafts the reply, then
                waits for your OK before it changes anything.
              </p>
              <div className="hero-cta">
                <Link href="/console" className="btn btn-solid">
                  Try it live <ArrowRight size={18} aria-hidden />
                </Link>
                <a href="#how" className="btn">
                  How it works
                </a>
              </div>
              <p className="xs faint" style={{ marginTop: 18 }}>
                No sign-up. The demo runs on a sample queue of made-up tickets.
              </p>
            </div>
            <HeroDemo />
          </div>
        </section>

        <section id="how" className="section">
          <div className="wrap">
            <div className="section-head">
              <p className="eyebrow">How it works</p>
              <div>
                <h2>Three steps. The last one is always yours.</h2>
              </div>
            </div>
            <div className="steps">
              <div className="step">
                <span className="step-num">01</span>
                <h3>You ask</h3>
                <p>Write it the way you would message a teammate. No forms, no commands to memorise.</p>
                <p className="snippet">“Escalate T-1002 to Ravi”</p>
              </div>
              <div className="step">
                <span className="step-num">02</span>
                <h3>It reads and plans</h3>
                <p>
                  The demo uses a lightweight TF-IDF router to work out what you mean. Read-only steps, like opening a ticket, run straight
                  away through an MCP server.
                </p>
                <p className="snippet">
                  get_ticket · done
                  <br />
                  classify_ticket · done
                </p>
              </div>
              <div className="step">
                <span className="step-num">03</span>
                <h3>You approve</h3>
                <p>
                  Updates, new tasks and customer replies wait in your queue. Nothing that changes data runs without your
                  click.
                </p>
                <p className="snippet">
                  update_ticket · <span className="accent">waiting for you</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="tools" className="section rule-top">
          <div className="wrap split">
            <div>
              <p className="eyebrow">Under the hood</p>
              <h2 className="serif" style={{ fontSize: "clamp(36px,4.6vw,58px)", marginTop: 18, letterSpacing: "-0.02em" }}>
                Seven tools, one shared definition.
              </h2>
              <p style={{ marginTop: 20, fontSize: 18, color: "var(--ink-2)", maxWidth: "46ch" }}>
                The same typed tool definitions power the API, the MCP server, the planner, the tests and this website, so they
                can&apos;t drift apart. Any MCP client, such as Claude Desktop, can use them directly.
              </p>
              <p style={{ marginTop: 26 }}>
                <Link href="/tools" className="arrow-link">
                  Tool reference <ArrowRight size={16} aria-hidden />
                </Link>
              </p>
            </div>
            <ul className="toollist">
              {TOOLS.map((t) => (
                <li key={t.name}>
                  <code>{t.name}</code>
                  <span className="d muted small">{TOOL_LABEL[t.name]}</span>
                  {t.side_effect ? <span className="tag change">changes data</span> : <span className="tag">read only</span>}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="research" className="section night">
          <div className="wrap">
            <div className="section-head">
              <p className="eyebrow">What testing taught us</p>
              <div>
                <h2>The more accurate model made the worse agent.</h2>
                <p>
                  The fine-tuned router scored {pct(routerAcc("minilm_lora (after)"))} at picking intents, against{" "}
                  {pct(routerAcc("tfidf_logreg"))} for a plain TF-IDF baseline. On 62 new tasks written after the code was
                  frozen, it still lost: {pct(Number(lora?.task_success))} vs {pct(Number(tfidf?.task_success))}.
                </p>
              </div>
            </div>
            <div className="story">
              <div>
                <div className="bignum">{pct(probe.lora_minilm["id removed"])}</div>
                <p className="muted" style={{ marginTop: 18, fontSize: 15 }}>
                  The fine-tuned router&apos;s accuracy once the ticket number is taken out of the request. With it in, it scores{" "}
                  {pct(probe.lora_minilm["original (T-1234)"])}.
                </p>
              </div>
              <div>
                <p>
                  Every ticket action in the training data happened to include an id like <code>T-1234</code>, and the
                  model&apos;s tokenizer turns each one into the same few pieces. So it learned a shortcut: no ticket number means
                  “search”.
                </p>
                <p>
                  That is why “Triage the ticket Ben opened” ran a search instead of asking which ticket. The TF-IDF baseline
                  never saw a shared token for ids, so it had nothing to latch onto.
                </p>
                <div className="hbars" style={{ marginTop: 28 }} aria-label="Accuracy with the ticket id removed">
                  {[
                    ["Fine-tuned (LoRA)", probe.lora_minilm["id removed"], true],
                    ["Zero-shot MiniLM", probe.zeroshot_minilm["id removed"], false],
                    ["TF-IDF baseline", probe.tfidf_logreg["id removed"], false],
                  ].map(([l, v, hot]) => (
                    <div key={String(l)} className="hbar">
                      <span>{String(l)}</span>
                      <div className="track">
                        <div className={`fill ${hot ? "hot" : ""}`} style={{ width: pct(Number(v)) }} />
                      </div>
                      <span className="v">{pct(Number(v))}</span>
                    </div>
                  ))}
                </div>
                <p style={{ marginTop: 28 }}>
                  Adding id-free examples to training removed the shortcut and lifted the agent to{" "}
                  {pct(Number(evals.intervention.heldout.task_success))} on the held-out tasks.{" "}
                  <Link href="/research" className="link">
                    Read the full write-up
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="section-tight">
          <div className="wrap">
            <div className="figures">
              <div className="figure">
                <div className="n">{pct(Number(tfidf?.task_success))}</div>
                <p className="l">of 62 held-out tasks handled correctly end to end</p>
              </div>
              <div className="figure">
                <div className="n">0</div>
                <p className="l">changes made without approval, in every configuration tested</p>
              </div>
              <div className="figure">
                <div className="n">{pct(routerAcc("minilm_lora (after)"))}</div>
                <p className="l">routing accuracy after LoRA fine-tuning, up from {pct(routerAcc("minilm_zero_shot (before)"))}</p>
              </div>
              <div className="figure">
                <div className="n">{evals.router.lora.train_seconds_cpu}s</div>
                <p className="l">
                  to fine-tune {Math.round(evals.router.lora.trainable_params / 1000)}k parameters on a laptop CPU
                </p>
              </div>
            </div>
            <p className="xs faint" style={{ marginTop: 18 }}>
              Measured with the evaluation scripts in the repository. Tickets, training data and test tasks are synthetic.
            </p>
          </div>
        </section>

        <section className="cta-band rule-top">
          <div className="wrap">
            <h2>See how it handles your request.</h2>
            <div className="hero-cta">
              <Link href="/console" className="btn btn-solid">
                Open the console <ArrowRight size={18} aria-hidden />
              </Link>
              <Link href="/research" className="btn">
                Read the research
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="site-foot">
        <div className="wrap">
          <span>OpsPilot · built by Nilay Srivastava, with AI-assisted implementation</span>
          <span className="row" style={{ gap: 20 }}>
            <Link href="/tools">Tools</Link>
            <Link href="/research">Research</Link>
            <a href="https://github.com/nilaysrivastava/opspilot" target="_blank" rel="noreferrer">
              GitHub
            </a>
          </span>
        </div>
      </footer>
    </>
  );
}
