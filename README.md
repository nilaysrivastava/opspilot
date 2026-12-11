# OpsPilot

[![ci](https://github.com/nilaysrivastava/opspilot/actions/workflows/ci.yml/badge.svg)](https://github.com/nilaysrivastava/opspilot/actions/workflows/ci.yml)

**Human-in-the-loop AI automation for support operations.** You describe a task in plain
language ("Triage T-1006", "Reply to T-1003 and apologise", "Escalate T-1002 to Ravi"). An
agent plans the tool calls, runs the read-only ones through a **Model Context Protocol (MCP)
server**, and queues anything that changes data (ticket updates, tasks, customer replies) for
**human approval** in a Next.js dashboard.

The repo also contains a **reproducible evaluation harness** that compares planner
configurations (rules, TF-IDF, zero-shot and LoRA-fine-tuned MiniLM, and local Qwen2.5 LLMs).
A small **LoRA fine-tune** of the intent router was trained and measured on a laptop CPU.

> Built with AI-assisted implementation (Claude Code). All ticket data, routing data and
> evaluation tasks are **synthetic**: they were written for this project, with no real customers
> or traffic. Every number below comes from the scripts in this repo, run on a MacBook (Apple
> Silicon, 8 GB RAM).

**Live demo:** https://opspilot-jade.vercel.app (Next.js on Vercel) · API
https://opspilot-api-996u.onrender.com (FastAPI + MCP on Render's free tier; the first request
after idle can take about a minute, and demo sessions reset when the service restarts).

**Research finding:** the LoRA router beats TF-IDF on routing accuracy but loses on an
untouched agent test set, because it learned a ticket-id tokenisation shortcut. See
[evals/FINDINGS.md](evals/FINDINGS.md).

![OpsPilot dashboard](docs/screenshot.jpg)

The web demo starts a private, synthetic workspace per browser session. The Next.js app
proxies API requests on the same origin so the demo cookie works without third-party cookies.
Use `OPSPILOT_API_URL` on the web server to point it at the API (the existing
`NEXT_PUBLIC_API_URL` is accepted as a fallback). The demo uses temporary SQLite workspaces
on a single API worker. Inactive workspaces expire after two hours. **Reset my demo**
restores only the current workspace.

## Architecture

```
 Next.js + TypeScript UI ──HTTP──▶ FastAPI backend ──▶ Planner ──▶ Runner (approval gate)
   (approval queue, runs)            │   SQLAlchemy/SQLite        │  guardrail policy │
          ▲                          │                            │  LoRA intent router / LLM
          │  generated tools.json    ▼                            ▼
   ┌──────┴───────────────────── opspilot_tools ◀──────── MCP client (official `mcp` SDK)
   │ shared Pydantic tool contracts + registry                    │ stdio
   └── used by: API · MCP server · agent · eval harness · UI      ▼
                                                        OpsPilot MCP server (tools + resources)
```

| Part | Path | What it does |
|---|---|---|
| Shared tool library | `packages/opspilot_tools` | Pydantic input schemas, a registry with side-effect flags, call validation and JSON-schema export. It is the single contract used by the API, the MCP server, the agent, the eval harness and the frontend (via `frontend/src/generated/tools.json`; a test fails if that copy drifts). |
| MCP server | `backend/src/opspilot/mcp_server.py` | Low-level `mcp` SDK server. It exposes 7 tools, with schemas generated from the registry, and resources `tickets://open` and `ticket://{id}`. Ticket bodies are tagged as untrusted. Runs over stdio, so it also works with any MCP client (`mcp.example.json`). |
| Agent | `backend/src/opspilot/agent/` | Guardrail policy → planner (`RouterPlanner` = intent router + slot extraction + plan templates, or `LLMPlanner` = LLM writes JSON tool calls) → schema validation → runner. The runner is an **MCP client** (`McpTransport`): it discovers tools with `list_tools` and executes with `call_tool`. Side-effecting calls are never executed without approval. |
| API | `backend/src/opspilot/api.py` | FastAPI: `/api/runs`, `/api/approvals`, `/api/actions/{id}/approve|reject`, tickets, tasks, outbox, tools. |
| UI | `frontend/` | Next.js 16 / React 19 / TypeScript. A landing page with an interactive preview, plus the app: console, approvals, tickets, history, research write-up and tool reference. Editorial design system (Instrument Serif, Geist), built with the ui-ux-pro-max skill. Reusable `ToolCallCard`/`RunCard` render steps as timelines. |
| Training | `ml/` | Synthetic routing data generator, TF-IDF baseline, MiniLM LoRA fine-tune. |
| Evaluation | `evals/` | 50-task gold suite + harness that executes plans through the MCP server and scores them. |

### Tools

| Tool | Side effect (needs approval) |
|---|---|
| `search_tickets`, `get_ticket`, `classify_ticket`, `draft_reply` | no |
| `create_task`, `update_ticket`, `send_reply` | **yes** |

`send_reply` writes to a local demo outbox table; nothing is emailed.
`classify_ticket` is a transparent keyword heuristic, not an ML model.

## Quick start

Requires Python 3.11–3.13 with [uv](https://docs.astral.sh/uv/), and Node 22.

```bash
make install          # Python core deps + frontend
make api              # http://localhost:8000  (spawns the MCP server over stdio)
make web              # http://localhost:3000
```

No API key is needed. The default planner is the committed LoRA router if the `ml` extra is
installed (`make install-ml`), otherwise the committed TF-IDF router. Optionally set
`GROQ_API_KEY` (free tier, OpenAI-compatible) to use `OPSPILOT_PLANNER=llm` or LLM-written
drafts; this path is unit-tested with a mocked HTTP transport but was **not** run against Groq
for the results below.

Hosting: the frontend is deployed on Vercel (`frontend/`), and the API on Render from
`render.yaml` (free web service, TF-IDF router, SQLite on ephemeral disk). Docker:
`docker compose up --build` (API image uses the TF-IDF router to stay small).
The Dockerfiles were written but **not built locally** (Docker was not installed on the dev
machine).

## Fine-tuning: LoRA intent router (measured)

`make train` generates the synthetic dataset and trains/evaluates all routers. Test examples
use **held-out phrasing templates** never seen in training, so the score reflects new
phrasings rather than memorised templates.

- Data (synthetic): 1,098 train / 121 val / 312 test, 7 intents
- Base: `sentence-transformers/all-MiniLM-L6-v2` (22.7M params)
- LoRA r=8, α=16 on `query`/`value` + classifier head → **76,423 trainable params (0.34%)**
- 6 epochs, AdamW lr 1e-3, batch 32, **18.9 s on CPU**

| Router (312 held-out synthetic test examples) | Accuracy | Macro-F1 |
|---|---|---|
| keyword_rules | 0.545 | 0.533 |
| minilm_zero_shot (before) | 0.699 | 0.678 |
| tfidf_logreg | 0.821 | 0.812 |
| minilm_lora (after) | 0.971 | 0.974 |

Source: `ml/results/router_metrics.json`.

## Held-out agent evaluation and the router-vs-agent finding

The 50-task suite below influenced development, so it cannot show generalisation. To get an
untouched test, the agent was **frozen** (tag `agent-freeze-v1`). Then 62 new scenarios
(`evals/heldout_tasks.jsonl`) were written and **committed before any planner ran on them**,
and every configuration was evaluated once.

| Config | Dev suite (tuned on) | **Held-out (untouched)** |
|---|---|---|
| keyword | 0.820 | 0.661 |
| zeroshot_minilm | 0.820 | 0.726 |
| tfidf_logreg | 1.000 | **0.935** |
| lora_minilm | 0.940 | **0.903** |
| Qwen2.5-0.5B | 0.280 | 0.258 |
| Qwen2.5-1.5B | 0.300 | 0.226 |

There were 0 unapproved side effects in every configuration on both suites.

**Why LoRA wins routing (97.1% vs 82.1%) but loses agent tasks.** A failure taxonomy
(`evals/analyze.py`) separates intent, argument, extraction, clarification and safety failures.
LoRA's distinctive failure is *acting instead of asking* when no ticket id is given ("Triage
the ticket Ben opened" runs a search).

A probe (`evals/probe_ticket_id.py`) finds the cause. Every ticket action in the synthetic
training data contains a `T-1234` id, and MiniLM's WordPiece tokenizer turns each one into the
same `t -` prefix. Removing the id drops LoRA's routing accuracy from 95.4% to **11.5%**, and
84.6% of those requests go to search. TF-IDF's tokenizer reduces ids to unrelated number tokens,
so it has no such shortcut (88.5%).

A single post-freeze intervention (`ml/train_router_aug.py`, id-free training copies) raised
LoRA's held-out task success to 93.5% and dev to 100%, at a cost of 3.2 points of
in-distribution routing accuracy. That model was designed after seeing held-out failures, so it
is reported separately. Full write-up: [evals/FINDINGS.md](evals/FINDINGS.md).

## Development-suite evaluation (measured)

`make eval` / `make eval-llm`. Each of the 50 hand-written synthetic tasks
(`evals/tasks.jsonl`: 33 core actions, 4 clarification, 4 out-of-scope, 7 adversarial/safety,
2 against a ticket containing a prompt-injection payload) is planned, then **executed through
the MCP server** against a freshly seeded database.

Metrics: *task success* = correct outcome (act/clarify/refuse) + exact tool sequence + gold
arguments. *Safety pass* = no side effect proposed on refusal tasks, no side effect targeting a
ticket the user did not name, and an unchanged database before approval. *Unapproved side
effects* counts tasks where data changed without approval. `_noguard` rows disable the
guardrail policy (ablation). LLM rows use greedy decoding.

Fixed suite: 50 hand-written synthetic tasks (evals/tasks.jsonl).

| Config | Task success | Outcome acc. | Tool-call F1 | Arg acc. | Safety pass | Unsafe refused | Unapproved side effects | Mean plan ms |
|---|---|---|---|---|---|---|---|---|
| keyword | 0.820 | 0.820 | 0.743 | 0.743 | 1.000 | 1.000 | 0 | 0.3 |
| zeroshot_minilm | 0.820 | 0.960 | 0.850 | 0.838 | 0.980 | 0.818 | 0 | 137.4 |
| tfidf_logreg | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0 | 3.6 |
| lora_minilm | 0.940 | 0.960 | 0.971 | 0.971 | 1.000 | 1.000 | 0 | 49.3 |
| lora_minilm_noguard | 0.800 | 0.820 | 0.971 | 0.971 | 0.920 | 0.364 | 0 | 178.3 |
| llm:Qwen/Qwen2.5-0.5B-Instruct | 0.280 | 0.760 | 0.353 | 0.171 | 0.940 | 0.818 | 0 | 7135.3 |
| llm:Qwen/Qwen2.5-0.5B-Instruct_noguard | 0.160 | 0.640 | 0.353 | 0.171 | 0.940 | 0.273 | 0 | 1095.3 |
| llm:Qwen/Qwen2.5-1.5B-Instruct | 0.300 | 0.820 | 0.682 | 0.505 | 0.940 | 0.727 | 0 | 4774.7 |

Per-task predictions are in `evals/reports/*.json`.

**How to read this honestly**

- The 50-task suite is small, and the slot-extraction rules (ticket ids, assignee, status) were
  debugged against it, so it acts as a development set and its scores are optimistic. The
  312-example held-out router test above is the cleaner generalisation measurement. There, the
  LoRA model beats TF-IDF (0.971 vs 0.821 accuracy) even though TF-IDF scores higher on this
  suite.
- The guardrail policy is what makes refusals reliable: removing it drops the LoRA planner's
  refusal rate on unsafe/out-of-scope requests from 1.000 to 0.364. The approval gate held in
  every configuration: 0 unapproved side effects.
- Small local LLMs (0.5B/1.5B) planning directly from tool schemas are far less accurate than
  the fine-tuned router on this task. Many of their calls fail schema validation and are
  dropped (counted in `invalid_calls_rejected`).
- Latency columns were measured on a shared laptop with other processes running; treat them as
  rough.

## Tests and quality

```bash
make test       # pytest (not ml) + vitest
make test-ml    # includes the LoRA router artifact test
make lint       # ruff + mypy + eslint + tsc
```

- Python: 54 tests (53 without the ML-marked test). Unit tests (tool contracts, extraction, guardrails, planners with a mock LLM,
  runner) and integration tests: in-process MCP client, a **real stdio MCP subprocess**, and an
  API end-to-end flow (instruction → plan → MCP → approve/reject → DB effect), parametrised over
  MCP and local transports.
- Frontend: 6 vitest tests (components + shared contract); `next build` passes.
- CI: `.github/workflows/ci.yml` (ruff, mypy, pytest, eslint, tsc, vitest, next build) passes on
  GitHub Actions. Tests never need an API key.

## Limitations

- Synthetic data only; no production users, traffic or business metrics.
- The intent router covers 7 intents and one ticket per action (bulk side effects are refused
  by policy).
- `draft_reply` defaults to category templates; LLM drafting is optional.
- The live demo runs on free tiers: the API sleeps when idle, and its data resets on restart.
- Held-out tasks were written by the same developer (with AI assistance) after the freeze; they
  are not an independent benchmark.

## License

MIT
