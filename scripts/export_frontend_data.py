"""Write the data the frontend renders: tool contracts + measured eval results.

    uv run python scripts/export_frontend_data.py
"""

from __future__ import annotations

import json
from pathlib import Path

from opspilot_tools import export_json_schema

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend" / "src" / "generated"


def _exact(summary_path: Path) -> list[dict]:
    """Summaries with task_success recomputed exactly from per-task rows (no double rounding)."""
    out = []
    for summ in json.loads(summary_path.read_text()):
        safe = summ["config"].replace(":", "_").replace("/", "_")
        rows_file = summary_path.parent / f"{safe}.json"
        rows = json.loads(rows_file.read_text())["rows"]
        out.append({**summ, "task_success": sum(r["success"] for r in rows) / len(rows)})
    return out


def eval_data() -> dict:
    router = json.loads((ROOT / "ml/results/router_metrics.json").read_text())
    lora = router["models"]["minilm_lora (after)"]["training"]
    return {
        "router": {
            "dataset": router["dataset"],
            "models": [{"name": k, **v["test"]} for k, v in router["models"].items()],
            "lora": {k: lora[k] for k in ("trainable_params", "total_params", "epochs",
                                          "train_seconds_cpu", "lora")},
        },
        "agent": _exact(ROOT / "evals/reports/summary.json"),
        "heldout": _exact(ROOT / "evals/reports_heldout/summary.json"),
        "heldout_causes": {
            cfg: {"failures": r["failures"], "n": r["n"], "causes": r["causes"]}
            for cfg, r in json.loads(
                (ROOT / "evals/reports_heldout/analysis.json").read_text()).items()
        },
        "probe": {
            name: {v: r[v]["accuracy"] for v in r} | {"removed_to_search":
                                                         r["id removed"]["to_search"]}
            for name, r in json.loads(
                (ROOT / "evals/reports_probe/ticket_id_probe.json").read_text())["routers"].items()
        },
        "intervention": {
            "router_test_accuracy": json.loads(
                (ROOT / "ml/results/router_aug_metrics.json").read_text())["test"]["accuracy"],
            "heldout": _exact(ROOT / "evals/reports_intervention/heldout/summary.json")[0],
            "dev": _exact(ROOT / "evals/reports_intervention/dev/summary.json")[0],
        },
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    export_json_schema(OUT / "tools.json")
    (OUT / "evals.json").write_text(json.dumps(eval_data(), indent=2) + "\n")


if __name__ == "__main__":
    main()
