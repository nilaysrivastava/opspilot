"""Shortcut probe: do routers use "has a ticket id" as a proxy for intent?

In the synthetic training data every triage/reply/close/escalate example contains a ticket id,
while search and out-of-scope examples never do. This probe takes the held-out router test
split, keeps the ticket-action examples, removes the ticket id (replacing it with a neutral
phrase), and measures how often each router still predicts the right intent and how often it
flips to search_tickets / out_of_scope. Nothing is trained or tuned here.

    uv run --extra ml python evals/probe_ticket_id.py
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend" / "src"))

from opspilot.agent.routers import load_router  # noqa: E402

TICKET_INTENTS = {"triage_ticket", "draft_reply", "close_ticket", "escalate_ticket"}
ID = re.compile(r"\b(?:ticket\s+)?T-\d{3,6}\b", re.IGNORECASE)
ROUTERS = ["keyword", "zeroshot_minilm", "tfidf_logreg", "lora_minilm"]


def id_rate_by_intent(rows: list[dict]) -> dict[str, float]:
    by: dict[str, list[bool]] = {}
    for r in rows:
        by.setdefault(r["label"], []).append(bool(ID.search(r["text"])))
    return {k: round(sum(v) / len(v), 3) for k, v in sorted(by.items())}


def main() -> None:
    data = ROOT / "ml" / "data"
    train = [json.loads(x) for x in (data / "router_train.jsonl").read_text().splitlines() if x]
    test = [json.loads(x) for x in (data / "router_test.jsonl").read_text().splitlines() if x]
    probe = [r for r in test if r["label"] in TICKET_INTENTS and ID.search(r["text"])]
    stripped = [{"text": re.sub(r"\s+", " ", ID.sub("the ticket", r["text"])).strip(),
                 "label": r["label"]} for r in probe]
    out: dict = {
        "n_probe": len(probe),
        "train_share_with_ticket_id": id_rate_by_intent(train),
        "routers": {},
    }
    for name in ROUTERS:
        router = load_router(name)
        orig = [router.predict(r["text"])[0] for r in probe]
        strp = [router.predict(r["text"])[0] for r in stripped]
        flips = Counter(p for p, r in zip(strp, stripped, strict=True) if p != r["label"])
        out["routers"][name] = {
            "acc_with_id": round(sum(p == r["label"] for p, r in zip(orig, probe, strict=True))
                                 / len(probe), 3),
            "acc_id_removed": round(sum(p == r["label"]
                                        for p, r in zip(strp, stripped, strict=True))
                                    / len(probe), 3),
            "flip_to_search": round(flips.get("search_tickets", 0) / len(probe), 3),
            "flip_to_out_of_scope": round(flips.get("out_of_scope", 0) / len(probe), 3),
            "examples": [{"text": s["text"], "gold": s["label"], "pred": p}
                         for s, p in zip(stripped, strp, strict=True) if p != s["label"]][:6],
        }
        print(name, {k: v for k, v in out["routers"][name].items() if k != "examples"})
    res = ROOT / "evals" / "reports_probe"
    res.mkdir(exist_ok=True)
    (res / "ticket_id_probe.json").write_text(json.dumps(out, indent=2))
    lines = ["| Router | Acc. with id | Acc. id removed | → search_tickets | → out_of_scope |",
             "|---|---|---|---|---|"]
    for n, r in out["routers"].items():
        lines.append(f"| {n} | {r['acc_with_id']:.3f} | {r['acc_id_removed']:.3f} | "
                     f"{r['flip_to_search']:.3f} | {r['flip_to_out_of_scope']:.3f} |")
    (res / "ticket_id_probe.md").write_text(
        f"# Ticket-id shortcut probe\n\n{len(probe)} held-out ticket-action examples, "
        f"ticket id replaced with 'the ticket'.\n\nTraining share with a ticket id per intent: "
        f"{out['train_share_with_ticket_id']}\n\n" + "\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
