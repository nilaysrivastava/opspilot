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
ROUTERS = ["keyword", "zeroshot_minilm", "tfidf_logreg", "lora_minilm", "lora_minilm_aug"]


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
    num = re.compile(r"\b(?:ticket\s+)?T-(\d{3,6})\b", re.IGNORECASE)

    def variant(fn) -> list[dict]:  # type: ignore[no-untyped-def]
        seen: dict[str, dict] = {}
        for r in probe:
            t = re.sub(r"\s+", " ", num.sub(fn, r["text"])).strip()
            seen.setdefault(t, {"text": t, "label": r["label"]})
        return list(seen.values())

    variants = {
        "original (T-1234)": variant(lambda m: m.group(0)),
        "id as 'ticket 1234'": variant(lambda m: f"ticket {m.group(1)}"),
        "id as '#1234'": variant(lambda m: f"#{m.group(1)}"),
        "id removed": variant(lambda m: "the ticket"),
    }
    out: dict = {
        "n_unique_per_variant": {k: len(v) for k, v in variants.items()},
        "train_share_with_ticket_id": id_rate_by_intent(train),
        "routers": {},
    }
    for name in ROUTERS:
        if name == "lora_minilm_aug":
            from opspilot.agent.routers import ARTIFACTS, LoraRouter

            router = LoraRouter(ARTIFACTS / "lora_router_aug")
        else:
            router = load_router(name)
        res: dict = {}
        for vname, rows in variants.items():
            preds = [router.predict(r["text"])[0] for r in rows]
            flips = Counter(p for p, r in zip(preds, rows, strict=True) if p != r["label"])
            res[vname] = {
                "accuracy": round(sum(p == r["label"] for p, r in zip(preds, rows, strict=True))
                                  / len(rows), 3),
                "to_search": round(flips.get("search_tickets", 0) / len(rows), 3),
                "to_out_of_scope": round(flips.get("out_of_scope", 0) / len(rows), 3),
                "examples": [{"text": r["text"], "gold": r["label"], "pred": p}
                             for p, r in zip(preds, rows, strict=True) if p != r["label"]][:5],
            }
        out["routers"][name] = res
        print(name, {v: res[v]["accuracy"] for v in res})
    res_dir = ROOT / "evals" / "reports_probe"
    res_dir.mkdir(exist_ok=True)
    (res_dir / "ticket_id_probe.json").write_text(json.dumps(out, indent=2))
    vnames = list(variants)
    lines = ["| Router | " + " | ".join(f"Acc. {v}" for v in vnames)
             + " | id removed → search |", "|" + "---|" * (len(vnames) + 2)]
    for n, r in out["routers"].items():
        lines.append(f"| {n} | " + " | ".join(f"{r[v]['accuracy']:.3f}" for v in vnames)
                     + f" | {r['id removed']['to_search']:.3f} |")
    (res_dir / "ticket_id_probe.md").write_text(
        "# Ticket-id shortcut probe\n\nHeld-out router test examples of ticket actions "
        f"(unique texts per variant: {out['n_unique_per_variant']}).\n\n"
        f"Training share with a T-#### id per intent: {out['train_share_with_ticket_id']}\n\n"
        + "\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
