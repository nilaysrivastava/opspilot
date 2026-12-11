import json

import pytest
from opspilot_tools import (
    INTENTS,
    REGISTRY,
    ToolCallError,
    export_json_schema,
    requires_approval,
    validate_call,
)


def test_registry_flags_side_effects():
    assert {n for n, t in REGISTRY.items() if t.side_effect} == {
        "create_task", "update_ticket", "send_reply"}
    assert requires_approval("send_reply") and not requires_approval("get_ticket")
    assert requires_approval("unknown_tool")  # unknown tools are treated as dangerous


def test_validate_call_accepts_and_rejects():
    assert validate_call("get_ticket", {"ticket_id": "T-1001"}).ticket_id == "T-1001"
    with pytest.raises(ToolCallError):
        validate_call("get_ticket", {"ticket_id": "1001"})
    with pytest.raises(ToolCallError):
        validate_call("update_ticket", {"ticket_id": "T-1001", "priority": "mega"})
    with pytest.raises(ToolCallError):
        validate_call("search_tickets", {"query": "x", "extra": 1})
    with pytest.raises(ToolCallError):
        validate_call("rm_rf", {})


def test_export_json_schema(tmp_path):
    path = tmp_path / "tools.json"
    doc = export_json_schema(path)
    assert json.loads(path.read_text()) == doc
    names = [t["name"] for t in doc["tools"]]
    assert names == list(REGISTRY)
    assert all(t["input_schema"]["type"] == "object" for t in doc["tools"])
    assert "out_of_scope" in INTENTS


def test_frontend_schema_copy_is_in_sync():
    from pathlib import Path

    p = Path(__file__).parents[1] / "frontend" / "src" / "generated" / "tools.json"
    assert json.loads(p.read_text()) == export_json_schema(), "run `make schema`"


def test_frontend_eval_copy_is_in_sync():
    import importlib.util
    from pathlib import Path

    root = Path(__file__).parents[1]
    spec = importlib.util.spec_from_file_location(
        "export_frontend_data", root / "scripts" / "export_frontend_data.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    current = json.loads((root / "frontend/src/generated/evals.json").read_text())
    assert current == mod.eval_data(), "run `make schema`"
