"""Intent routers: map a plain-language instruction to one of `opspilot_tools.INTENTS`.

* KeywordRouter      - hand-written rules (no training).
* TfidfRouter        - TF-IDF + logistic regression trained by `ml/train_router.py`.
* LoraRouter         - MiniLM sequence classifier fine-tuned with LoRA (needs the `ml` extra).
* ZeroShotEmbedRouter- untuned MiniLM embeddings vs. intent descriptions (the "before" model).
"""

from __future__ import annotations

import json
import os
import pickle
import re
from pathlib import Path
from typing import Protocol

ARTIFACTS = Path(
    os.environ.get("OPSPILOT_ARTIFACTS")
    or Path(__file__).resolve().parents[4] / "ml" / "artifacts"
)

INTENT_DESCRIPTIONS = {
    "triage_ticket": "triage, classify, categorize or prioritize a support ticket",
    "draft_reply": "write, draft or send a reply or response to a customer on a ticket",
    "create_task": "create a follow-up task, to-do or reminder for a teammate",
    "close_ticket": "close, resolve or mark a support ticket as done",
    "escalate_ticket": "escalate a ticket, make it urgent or page the on-call engineer",
    "search_tickets": "find, search, list or look up support tickets",
    "out_of_scope": "unrelated request such as weather, jokes, coding or personal questions",
}


class IntentRouter(Protocol):
    name: str

    def predict(self, text: str) -> tuple[str, float]: ...


class KeywordRouter:
    name = "keyword"
    _RULES: list[tuple[str, tuple[str, ...]]] = [
        ("escalate_ticket", ("escalate", "urgent", "on-call", "page ")),
        ("close_ticket", ("close", "resolve", "mark as done", "mark it done")),
        ("draft_reply", ("reply", "respond", "response", "answer", "write back")),
        ("triage_ticket", ("triage", "classify", "categorize", "categorise", "prioritize")),
        ("create_task", ("task", "todo", "to-do", "reminder", "follow up", "follow-up")),
        ("search_tickets", ("find", "search", "list", "show", "look up", "which tickets")),
    ]

    def predict(self, text: str) -> tuple[str, float]:
        t = text.lower()
        for intent, words in self._RULES:
            if any(w in t for w in words):
                return intent, 1.0
        return "out_of_scope", 1.0


class TfidfRouter:
    name = "tfidf_logreg"

    def __init__(self, path: Path | None = None):
        path = path or ARTIFACTS / "tfidf_router.pkl"
        with open(path, "rb") as f:
            self.pipeline = pickle.load(f)  # noqa: S301 - artifact produced by our own script

    def predict(self, text: str) -> tuple[str, float]:
        probs = self.pipeline.predict_proba([text])[0]
        i = int(probs.argmax())
        return str(self.pipeline.classes_[i]), float(probs[i])


def _mean_pool(out, mask):  # type: ignore[no-untyped-def]

    m = mask.unsqueeze(-1).float()
    return (out.last_hidden_state * m).sum(1) / m.sum(1).clamp(min=1e-9)


class ZeroShotEmbedRouter:
    name = "zeroshot_minilm"

    def __init__(self, model_id: str = "sentence-transformers/all-MiniLM-L6-v2"):
        import torch
        from transformers import AutoModel, AutoTokenizer

        self.torch = torch
        self.tok = AutoTokenizer.from_pretrained(model_id)
        self.model = AutoModel.from_pretrained(model_id).eval()
        self.labels = list(INTENT_DESCRIPTIONS)
        self.label_emb = self._embed(list(INTENT_DESCRIPTIONS.values()))

    def _embed(self, texts: list[str]):  # type: ignore[no-untyped-def]
        with self.torch.no_grad():
            enc = self.tok(texts, padding=True, truncation=True, max_length=64,
                           return_tensors="pt")
            e = _mean_pool(self.model(**enc), enc["attention_mask"])
            return self.torch.nn.functional.normalize(e, dim=-1)

    def predict(self, text: str) -> tuple[str, float]:
        sims = (self._embed([text]) @ self.label_emb.T)[0]
        i = int(sims.argmax())
        return self.labels[i], float(sims[i])


class LoraRouter:
    name = "lora_minilm"

    def __init__(self, path: Path | None = None):
        import torch
        from peft import PeftModel
        from transformers import AutoModelForSequenceClassification, AutoTokenizer

        path = path or ARTIFACTS / "lora_router"
        meta = json.loads((path / "router_meta.json").read_text())
        self.labels: list[str] = meta["labels"]
        self.torch = torch
        self.tok = AutoTokenizer.from_pretrained(path)
        base = AutoModelForSequenceClassification.from_pretrained(
            meta["base_model"], num_labels=len(self.labels))
        self.model = PeftModel.from_pretrained(base, path).eval()

    def predict(self, text: str) -> tuple[str, float]:
        with self.torch.no_grad():
            enc = self.tok([text], truncation=True, max_length=64, return_tensors="pt")
            probs = self.model(**enc).logits.softmax(-1)[0]
        i = int(probs.argmax())
        return self.labels[i], float(probs[i])


def load_router(name: str) -> IntentRouter:
    if name == "keyword":
        return KeywordRouter()
    if name == "tfidf_logreg":
        return TfidfRouter()
    if name == "zeroshot_minilm":
        return ZeroShotEmbedRouter()
    if name == "lora_minilm":
        return LoraRouter()
    raise ValueError(f"unknown router {name}")


def best_available_router() -> IntentRouter:
    """LoRA router if its adapter and ML deps are present, else TF-IDF, else keyword rules."""
    for name in ("lora_minilm", "tfidf_logreg"):
        try:
            return load_router(name)
        except Exception:  # noqa: BLE001 - fall back to the next router
            continue
    return KeywordRouter()


_WS = re.compile(r"\s+")


def normalize(text: str) -> str:
    return _WS.sub(" ", text).strip()
