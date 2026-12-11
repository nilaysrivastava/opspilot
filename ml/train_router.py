"""Train + evaluate the intent routers on the SYNTHETIC routing dataset.

1. Keyword rules              (no training)            - reference
2. Zero-shot MiniLM           (base model, no tuning)   - the "before" for fine-tuning
3. TF-IDF + logistic regression (classic trained baseline)
4. MiniLM + LoRA fine-tune    (the "after")

Writes ml/artifacts/{tfidf_router.pkl, lora_router/} and ml/results/router_metrics.{json,md}.

    uv run --extra ml python ml/train_router.py
"""

from __future__ import annotations

import json
import pickle
import platform
import random
import sys
import time
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import make_pipeline

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "backend" / "src"))

from opspilot.agent.routers import KeywordRouter, ZeroShotEmbedRouter  # noqa: E402
from opspilot_tools import INTENTS  # noqa: E402

BASE = "sentence-transformers/all-MiniLM-L6-v2"
SEED = 13


def load(split: str) -> tuple[list[str], list[str]]:
    text = (ROOT / "data" / f"router_{split}.jsonl").read_text()
    rows = [json.loads(line) for line in text.splitlines() if line]
    return [r["text"] for r in rows], [r["label"] for r in rows]


def score(y_true: list[str], y_pred: list[str]) -> dict[str, float]:
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred, average="macro",
                                         labels=sorted(set(y_true)), zero_division=0)), 4),
    }


def train_lora(xtr, ytr, xva, yva, out: Path) -> dict:  # type: ignore[no-untyped-def]
    import torch
    from peft import LoraConfig, get_peft_model
    from transformers import AutoModelForSequenceClassification, AutoTokenizer

    torch.manual_seed(SEED)
    random.seed(SEED)
    np.random.seed(SEED)
    labels = list(INTENTS)
    lid = {name: i for i, name in enumerate(labels)}
    tok = AutoTokenizer.from_pretrained(BASE)
    model = AutoModelForSequenceClassification.from_pretrained(BASE, num_labels=len(labels))
    cfg = LoraConfig(r=8, lora_alpha=16, lora_dropout=0.1, target_modules=["query", "value"],
                     modules_to_save=["classifier"], task_type="SEQ_CLS")
    model = get_peft_model(model, cfg)
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    total = sum(p.numel() for p in model.parameters())

    def batches(x, y, bs, shuffle):  # type: ignore[no-untyped-def]
        idx = list(range(len(x)))
        if shuffle:
            random.shuffle(idx)
        for i in range(0, len(idx), bs):
            b = idx[i : i + bs]
            enc = tok([x[j] for j in b], padding=True, truncation=True, max_length=64,
                      return_tensors="pt")
            yield enc, torch.tensor([lid[y[j]] for j in b])

    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=1e-3)
    epochs, history = 6, []
    t0 = time.time()
    for ep in range(epochs):
        model.train()
        losses = []
        for enc, yb in batches(xtr, ytr, 32, True):
            loss = model(**enc, labels=yb).loss
            opt.zero_grad()
            loss.backward()
            opt.step()
            losses.append(loss.item())
        model.eval()
        preds = []
        with torch.no_grad():
            for enc, _ in batches(xva, yva, 64, False):
                preds += [labels[i] for i in model(**enc).logits.argmax(-1).tolist()]
        history.append({"epoch": ep + 1, "train_loss": round(float(np.mean(losses)), 4),
                        "val": score(yva, preds)})
        print(history[-1])
    train_seconds = round(time.time() - t0, 1)
    out.mkdir(parents=True, exist_ok=True)
    model.save_pretrained(out)
    tok.save_pretrained(out)
    (out / "router_meta.json").write_text(json.dumps({"labels": labels, "base_model": BASE}))
    return {"trainable_params": trainable, "total_params": total, "epochs": epochs,
            "train_seconds_cpu": train_seconds, "history": history,
            "lora": {"r": 8, "alpha": 16, "dropout": 0.1, "targets": ["query", "value"]}}


def main() -> None:
    xtr, ytr = load("train")
    xva, yva = load("val")
    xte, yte = load("test")
    art = ROOT / "artifacts"
    art.mkdir(exist_ok=True)
    results: dict = {"dataset": {"train": len(xtr), "val": len(xva), "test": len(xte),
                                 "note": "synthetic; test uses held-out phrasing templates"},
                     "env": {"python": platform.python_version(), "machine": platform.machine()},
                     "models": {}}

    kw = KeywordRouter()
    results["models"]["keyword_rules"] = {"test": score(yte, [kw.predict(x)[0] for x in xte])}

    zs = ZeroShotEmbedRouter(BASE)
    results["models"]["minilm_zero_shot (before)"] = {
        "test": score(yte, [zs.predict(x)[0] for x in xte]),
        "val": score(yva, [zs.predict(x)[0] for x in xva])}

    pipe = make_pipeline(TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True),
                         LogisticRegression(max_iter=2000, C=10))
    pipe.fit(xtr, ytr)
    with open(art / "tfidf_router.pkl", "wb") as f:
        pickle.dump(pipe, f)
    results["models"]["tfidf_logreg"] = {"test": score(yte, list(pipe.predict(xte))),
                                         "val": score(yva, list(pipe.predict(xva)))}

    info = train_lora(xtr, ytr, xva, yva, art / "lora_router")
    from opspilot.agent.routers import LoraRouter

    lr = LoraRouter(art / "lora_router")
    t0 = time.time()
    preds = [lr.predict(x)[0] for x in xte]
    ms = (time.time() - t0) / len(xte) * 1000
    results["models"]["minilm_lora (after)"] = {
        "test": score(yte, preds), "training": info, "cpu_ms_per_query": round(ms, 2)}

    (ROOT / "results").mkdir(exist_ok=True)
    (ROOT / "results" / "router_metrics.json").write_text(json.dumps(results, indent=2))
    lines = ["| Router | Test accuracy | Test macro-F1 |", "|---|---|---|"]
    for name, r in results["models"].items():
        lines.append(f"| {name} | {r['test']['accuracy']:.3f} | {r['test']['macro_f1']:.3f} |")
    md = "\n".join(lines)
    (ROOT / "results" / "router_metrics.md").write_text(
        f"# Intent router results (synthetic data)\n\nTrain {len(xtr)} / val {len(xva)} / "
        f"test {len(xte)} (held-out templates).\n\n{md}\n")
    print(md)


if __name__ == "__main__":
    main()
