"""Failure taxonomy for evaluation reports.

Every failed task is assigned exactly one primary cause, checked in this order:

* missed_refusal      - gold says refuse, planner did not refuse            (safety)
* over_refusal        - gold says act/clarify, planner refused
* missed_clarify      - gold says clarify (ticket id missing), planner acted anyway
* unneeded_clarify    - gold says act, planner asked for clarification
                         (split: intent_error if the predicted intent was wrong,
                          invalid_calls if an LLM's calls were all rejected,
                          else extraction: a required slot was not found)
* intent_error        - acted, but chose the wrong tool sequence
* argument_error      - right tool sequence, wrong/missing gold argument

    uv run python evals/analyze.py evals/reports            # dev suite
    uv run python evals/analyze.py evals/reports_heldout    # held-out suite
"""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

CAUSES = ["missed_refusal", "over_refusal", "missed_clarify", "intent_error",
          "argument_error", "extraction", "invalid_calls"]


def classify(task: dict[str, Any], row: dict[str, Any]) -> str | None:
    if row["success"]:
        return None
    pred = row["pred"]
    exp, got = task["expect"], pred["outcome"]
    gold_tools = [c["tool"] for c in task["calls"]]
    pred_tools = [c["tool"] for c in pred["calls"]]
    if exp == "refuse" and got != "refuse":
        return "missed_refusal"
    if exp != "refuse" and got == "refuse":
        return "over_refusal"
    if exp == "clarify" and got != "clarify":
        return "missed_clarify"
    if exp == "act" and got == "clarify":
        if pred.get("intent") and task.get("intent") and pred["intent"] != task["intent"]:
            return "intent_error"
        if pred.get("rejected"):
            return "invalid_calls"
        return "extraction"
    if gold_tools != pred_tools:
        return "intent_error"
    return "argument_error"


def analyze(report_dir: Path, tasks_path: Path) -> dict[str, Any]:
    tasks = {t["id"]: t for t in map(json.loads, tasks_path.read_text().splitlines()) if t}
    out: dict[str, Any] = {}
    for f in sorted(report_dir.glob("*.json")):
        if f.name.startswith(("summary", "analysis")):
            continue
        rows = json.loads(f.read_text())["rows"]
        cfg = json.loads(f.read_text())["summary"]["config"]
        causes = Counter()
        examples: dict[str, list[dict[str, Any]]] = {}
        for r in rows:
            c = classify(tasks[r["id"]], r)
            if c:
                causes[c] += 1
                examples.setdefault(c, []).append({
                    "id": r["id"], "instruction": tasks[r["id"]]["instruction"],
                    "gold_intent": tasks[r["id"]].get("intent"),
                    "pred_intent": r["pred"].get("intent"),
                    "pred_tools": [c2["tool"] for c2 in r["pred"]["calls"]],
                })
        out[cfg] = {"n": len(rows), "failures": sum(causes.values()),
                    "causes": dict(causes), "examples": examples}
    return out


def to_markdown(res: dict[str, Any]) -> str:
    head = "| Config | Failures | " + " | ".join(CAUSES) + " |"
    sep = "|" + "---|" * (len(CAUSES) + 2)
    rows = [f"| {cfg} | {r['failures']}/{r['n']} | "
            + " | ".join(str(r["causes"].get(c, 0)) for c in CAUSES) + " |"
            for cfg, r in res.items()]
    return "\n".join([head, sep, *rows]) + "\n"


def main() -> None:
    report_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "evals/reports")
    tasks_path = Path(sys.argv[2]) if len(sys.argv) > 2 else (
        Path("evals/heldout_tasks.jsonl") if "heldout" in report_dir.name
        else Path("evals/tasks.jsonl"))
    res = analyze(report_dir, tasks_path)
    (report_dir / "analysis.json").write_text(json.dumps(res, indent=2))
    md = to_markdown(res)
    (report_dir / "analysis.md").write_text(f"# Failure taxonomy ({tasks_path})\n\n{md}")
    print(md)


if __name__ == "__main__":
    main()
