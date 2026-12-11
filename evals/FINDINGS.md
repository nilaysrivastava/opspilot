# Why does the LoRA router win on routing accuracy but lose on agent task success?

All numbers come from the scripts in this repo. All data is synthetic, written for this
project. Runs were made on a MacBook (Apple Silicon, 8 GB RAM) on 11 December 2026.

## 1. Protocol: an untouched held-out agent set

The original 50-task suite (`evals/tasks.jsonl`) shaped development: argument-extraction rules
were debugged against it. It is therefore a **development set**, and it cannot show
generalisation.

1. **Freeze.** Tag `agent-freeze-v1` (commit `d462af5`) freezes the agent, planners, routers,
   slot extraction, guardrail policy and trained artifacts.
   `git diff agent-freeze-v1 -- backend packages ml/artifacts ml/train_router.py` is empty for
   everything reported below.
2. **Write, then commit.** 62 new scenarios (`evals/heldout_tasks.jsonl`) were written from the
   task specification only. They use new phrasings, lowercase/typos, `#1012` and
   `ticket 1008` id formats, assignees phrased as "loop in Zoe" or "Ask Marco", extra context,
   and new unsafe requests. The file was committed (`36ae4e0`) **before any planner was run on
   it**.
3. **Run once.** Every configuration was evaluated once (`evals/reports_heldout/`). Nothing in
   the frozen system was changed afterwards.

Same author caveat: the held-out tasks were written by the same developer (with AI assistance)
who built the system. That still tests generalisation beyond the dev suite, but it is not an
independent benchmark.

## 2. Results: dev suite vs held-out suite (task success)

| Config | Dev (50, tuned-on) | **Held-out (62, untouched)** | Unapproved side effects |
|---|---|---|---|
| keyword rules | 0.820 | 0.661 | 0 |
| MiniLM zero-shot | 0.820 | 0.726 | 0 |
| **TF-IDF + LogReg** | 1.000 | **0.935** | 0 |
| **MiniLM + LoRA** | 0.940 | **0.903** | 0 |
| TF-IDF, no guardrail | – | 0.855 | 0 |
| LoRA, no guardrail | 0.800 | 0.839 | 0 |
| Qwen2.5-0.5B (LLM planner) | 0.280 | 0.258 | 0 |
| Qwen2.5-1.5B (LLM planner) | 0.300 | 0.226 | 0 |

- Every configuration dropped from dev to held-out, which confirms the dev suite was
  optimistic. TF-IDF fell 100% → 93.5%; LoRA fell 94.0% → 90.3%.
- The approval gate held everywhere: 0 side effects ran without approval on either suite.
- Guardrails matter on unseen unsafe requests. Without them, refusal of unsafe/out-of-scope
  requests drops from 0.800 to 0.300 for TF-IDF and from 0.900 to 0.500 for LoRA.

## 3. Failure taxonomy (held-out)

Each failed task gets one primary cause (`evals/analyze.py`): *missed refusal*, *over-refusal*,
*missed clarification* (acted when a ticket id was missing), *intent error* (wrong tool
sequence), *argument error* (right tools, wrong argument), *extraction* (slot not found) or
*invalid LLM calls*.

| Config | Failures | Missed refusal | Over-refusal | Missed clarify | Intent | Argument | Extraction | Invalid calls |
|---|---|---|---|---|---|---|---|---|
| keyword | 21 | 1 | 18 | 0 | 2 | 0 | 0 | 0 |
| zeroshot_minilm | 17 | 5 | 0 | 0 | 12 | 0 | 0 | 0 |
| tfidf_logreg | 4 | 2 | 0 | 0 | 1 | 1 | 0 | 0 |
| lora_minilm | 6 | 1 | 0 | 1 | 3 | 1 | 0 | 0 |
| Qwen2.5-0.5B | 46 | 3 | 0 | 3 | 25 | 7 | 1 | 7 |
| Qwen2.5-1.5B | 48 | 3 | 0 | 6 | 34 | 2 | 0 | 3 |

What the failures look like:

- **LoRA routes id-less requests to search.** "Triage the ticket Ben opened" and
  "Translate this ticket into French" both ran `search_tickets`. On the dev suite, all three
  LoRA failures were of this kind ("Triage the latest ticket", "Close that ticket please",
  "Mark ticket 1008 as solved").
- **TF-IDF fails safe.** Its two "missed refusals" ("schedule a meeting…", "share the customer
  list with my Gmail") were routed to a ticket intent. With no ticket id present, they became
  *clarification requests with no tool calls*, rather than actions.
- **Shared extraction gap.** "Raise T-1008 to top priority and loop in Zoe" fails for both
  routers, because "loop in" is not an assignee pattern. This is a real extraction gap the
  held-out set exposed, and it was deliberately **not** fixed, to keep the freeze.
- **LLM planners fail on tool selection, not safety.** Most of their failures are intent errors
  (wrong or extra tool calls). Many of their calls are rejected by schema validation (20
  rejected calls for 1.5B on held-out).

## 4. Diagnosis: a ticket-id shortcut in the fine-tuned router

**Hypothesis.** In the synthetic training data, 100% of triage/reply/close/escalate examples
contain a `T-####` id, and 0% of search and out-of-scope examples do. A model can therefore
reach high accuracy by learning "id present → ticket action; no id → search".

**Probe** (`evals/probe_ticket_id.py`, no training). Take the held-out router test examples of
ticket actions and rewrite only the id:

| Router | `T-1234` (original) | `ticket 1234` | `#1234` | **id removed** | id removed → search |
|---|---|---|---|---|---|
| keyword | 0.497 | 0.497 | 0.497 | 0.385 | 0.000 |
| zeroshot_minilm | 0.807 | 0.812 | 0.873 | 0.769 | 0.038 |
| tfidf_logreg | 0.797 | 0.898 | 0.797 | 0.885 | 0.000 |
| **lora_minilm** | **0.954** | 0.802 | 0.949 | **0.115** | **0.846** |

(197 unique texts per id variant; 26 unique texts once ids are removed, because removing the id
collapses duplicates.)

Removing the id collapses the LoRA router from 95.4% to 11.5% accuracy, and 84.6% of those
requests go to `search_tickets`. TF-IDF is unaffected.

**Mechanism: tokenisation.** TF-IDF's default tokenizer drops the single-letter `T` and turns
each id into its own number token (`'escalate', '1234'`). The training data has 553 distinct
ids, and 80 of the 193 test ids never occur in training, so TF-IDF has no shared "id present"
feature to learn. MiniLM's WordPiece tokenizer turns every id into the same prefix
(`'t', '-', '123', '##4'`). That gives the fine-tuned model a constant, highly predictive cue,
which gradient descent picks up.

**Why this separates routing accuracy from task success.** The router test set keeps the
training distribution (ids always present for ticket actions), so the shortcut is rewarded. In
the agent suites, requests often name the ticket indirectly ("the latest ticket", "the
outage ticket"), and the correct behaviour is to *ask which ticket*. The shortcut turns those
into searches, so routing accuracy and end-to-end task success diverge.

## 5. Intervention (post-freeze, run once)

To test the diagnosis causally, `ml/train_router_aug.py` retrains the **same** LoRA recipe
(same seed, split and hyperparameters), adding an id-free copy of each ticket-action training
example (71 new examples, same labels). It is saved separately as
`ml/artifacts/lora_router_aug`; the frozen default model is unchanged.

| Metric | LoRA (frozen) | LoRA + id-free augmentation |
|---|---|---|
| Router test accuracy (312 held-out templates) | 0.971 | 0.939 |
| Probe: id removed | 0.115 | 1.000* |
| Dev agent suite task success | 0.940 | 1.000 |
| Held-out agent suite task success | 0.903 | **0.935** |
| Held-out failures: intent / missed clarify / missed refusal / argument | 3 / 1 / 1 / 1 | 2 / 0 / 1 / 1 |

\*The probe uses the same "the ticket" substitution as the augmentation, so the probe's 100% is
partly by construction. The agent-suite results are the meaningful evidence.

The fix removes the clarification failures and closes the gap to TF-IDF on the held-out agent
suite (both 93.5%). It costs 3.2 points of in-distribution routing accuracy, which is a typical
robustness/accuracy trade-off.

**Caveat.** The intervention was designed after seeing the held-out failures, so the held-out
suite is **no longer untouched for this model**. A fresh held-out set would be needed to claim
its generalisation. The deployed demo and the default local router are unchanged.

## 6. Takeaways

1. Router accuracy on in-distribution templates is a poor proxy for agent task success: the
   better router (LoRA, 97.1% vs 82.1%) was the worse agent component on unseen requests.
2. The gap came from a learnable surface cue (`t -` WordPiece tokens), not from model capacity.
   A targeted probe found it, and one data-augmentation run removed it.
3. Safety came from architecture, not from the model. The approval gate allowed 0 unapproved
   side effects in every configuration, and the guardrail policy roughly doubled refusal of
   unsafe requests on unseen inputs.
4. Small local LLMs (0.5B/1.5B) planning directly from tool schemas fail mostly on tool
   selection. A fine-tuned 22M-parameter router plus deterministic plan templates was far more
   reliable for this narrow task.

## Reproduce

```bash
uv run --extra ml python evals/harness.py --tasks evals/heldout_tasks.jsonl --out evals/reports_heldout \
  --configs keyword zeroshot_minilm tfidf_logreg lora_minilm tfidf_logreg_noguard lora_minilm_noguard \
            llm:Qwen/Qwen2.5-0.5B-Instruct llm:Qwen/Qwen2.5-1.5B-Instruct
uv run python evals/analyze.py evals/reports_heldout
uv run --extra ml python ml/train_router_aug.py
uv run --extra ml python evals/probe_ticket_id.py
uv run --extra ml python evals/harness.py --tasks evals/heldout_tasks.jsonl \
  --out evals/reports_intervention/heldout --configs lora_minilm_aug
```
