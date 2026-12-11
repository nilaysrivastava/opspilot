"""Write the data the frontend renders: tool contracts + measured eval results.

    uv run python scripts/export_frontend_data.py
"""

from __future__ import annotations

import json
from pathlib import Path

from opspilot_tools import export_json_schema

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend" / "src" / "generated"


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
        "agent": json.loads((ROOT / "evals/reports/summary.json").read_text()),
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    export_json_schema(OUT / "tools.json")
    (OUT / "evals.json").write_text(json.dumps(eval_data(), indent=2) + "\n")


if __name__ == "__main__":
    main()
