"""Post-freeze intervention: does removing the ticket-id shortcut fix the LoRA router?

Identical LoRA recipe to train_router.py (same seed, data split and hyperparameters), but the
training split is augmented with an id-free copy of every ticket-action example
("close T-1234" -> "close the ticket", same label). Saved separately as
ml/artifacts/lora_router_aug so the frozen default model is untouched. Run once.

    uv run --extra ml python ml/train_router_aug.py
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT.parent / "backend" / "src"))

from train_router import load, score, train_lora  # noqa: E402

TICKET_INTENTS = {"triage_ticket", "draft_reply", "close_ticket", "escalate_ticket"}
ID = re.compile(r"\b(?:ticket\s+)?T-\d{3,6}\b", re.IGNORECASE)


def main() -> None:
    xtr, ytr = load("train")
    xva, yva = load("val")
    xte, yte = load("test")
    seen = set(xtr)
    added = 0
    for x, y in list(zip(xtr, ytr, strict=True)):
        if y in TICKET_INTENTS and ID.search(x):
            t = re.sub(r"\s+", " ", ID.sub("the ticket", x)).strip()
            if t not in seen:
                seen.add(t)
                xtr.append(t)
                ytr.append(y)
                added += 1
    out = ROOT / "artifacts" / "lora_router_aug"
    info = train_lora(xtr, ytr, xva, yva, out)
    from opspilot.agent.routers import LoraRouter

    r = LoraRouter(out)
    res = {"augmented_examples_added": added, "train_size": len(xtr),
           "test": score(yte, [r.predict(x)[0] for x in xte]), "training": info}
    (ROOT / "results" / "router_aug_metrics.json").write_text(json.dumps(res, indent=2))
    print(json.dumps({k: v for k, v in res.items() if k != "training"}))


if __name__ == "__main__":
    main()
