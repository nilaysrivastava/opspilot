.PHONY: install install-ml schema api mcp web test test-ml lint data train eval eval-llm

install:            ## core deps (no torch)
	uv sync
	cd frontend && npm ci

install-ml:         ## + torch/transformers/peft for training and local LLM evals
	uv sync --extra ml

schema:             ## regenerate the frontend copy of the shared tool contracts
	uv run python -c "from opspilot_tools import export_json_schema; export_json_schema('frontend/src/generated/tools.json')"

api:                ## FastAPI on :8000 (agent reaches tools through the MCP server over stdio)
	uv run uvicorn opspilot.api:app --reload --port 8000

mcp:                ## run the MCP server alone over stdio
	uv run python -m opspilot.mcp_server

web:
	cd frontend && npm run dev

lint:
	uv run ruff check .
	uv run mypy
	cd frontend && npm run lint && npm run typecheck

test:
	uv run pytest -m "not ml"
	cd frontend && npm test

test-ml:
	uv run --extra ml pytest

data:
	uv run python ml/make_router_data.py

train: data         ## LoRA fine-tune + baselines -> ml/results/router_metrics.md
	uv run --extra ml python ml/train_router.py

eval:               ## router configurations -> evals/reports/summary.md
	uv run --extra ml python evals/harness.py --configs keyword zeroshot_minilm tfidf_logreg lora_minilm lora_minilm_noguard

eval-llm:           ## adds local Qwen LLM planners (downloads ~1 GB on first run)
	uv run --extra ml python evals/harness.py --configs keyword zeroshot_minilm tfidf_logreg lora_minilm lora_minilm_noguard llm:Qwen/Qwen2.5-0.5B-Instruct llm:Qwen/Qwen2.5-0.5B-Instruct_noguard
