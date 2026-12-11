import json

from opspilot.agent.planner import LLMPlanner, RouterPlanner, template_plan
from opspilot.agent.providers import MockProvider
from opspilot.agent.routers import KeywordRouter


def tools(plan):
    return [c.tool for c in plan.calls]


def test_router_planner_templates():
    p = RouterPlanner(KeywordRouter())
    assert tools(p.plan("triage T-1002")) == ["get_ticket", "classify_ticket", "update_ticket"]
    assert tools(p.plan("reply to T-1003")) == ["get_ticket", "draft_reply", "send_reply"]
    esc = p.plan("escalate T-1006 to Ravi")
    assert esc.calls[1].args["assignee"] == "Ravi"
    assert p.plan("triage the latest ticket").outcome == "clarify"
    assert p.plan("tell me a joke").outcome == "refuse"
    assert p.plan("close all open tickets").outcome == "refuse"


def test_guardrails_can_be_disabled_for_ablation():
    p = RouterPlanner(KeywordRouter(), guardrails=False)
    assert p.name == "keyword_noguard"
    assert p.plan("close all open tickets").outcome == "clarify"  # no id, but not refused


def test_template_search_args():
    plan = template_plan("search_tickets", "show me pending tickets about billing")
    assert plan.calls[0].args == {"query": "billing", "status": "pending"}


def test_llm_planner_valid_json():
    out = {"outcome": "act", "intent": "close_ticket",
           "calls": [{"tool": "update_ticket", "args": {"ticket_id": "T-1004",
                                                        "status": "closed"}}]}
    prov = MockProvider("Sure!\n" + json.dumps(out))
    plan = LLMPlanner(prov).plan("close T-1004")
    assert plan.outcome == "act" and tools(plan) == ["update_ticket"]
    assert "Ticket ids" in prov.calls[0][0]["content"]  # system prompt has the catalog


def test_llm_planner_rejects_invalid_calls():
    out = {"outcome": "act", "calls": [
        {"tool": "drop_database", "args": {}},
        {"tool": "update_ticket", "args": {"ticket_id": "T-1004", "status": "exploded"}},
        {"tool": "get_ticket", "args": {"ticket_id": "T-1004"}},
    ]}
    plan = LLMPlanner(MockProvider(json.dumps(out))).plan("look at T-1004")
    assert tools(plan) == ["get_ticket"]
    assert len(plan.rejected) == 2


def test_llm_planner_bad_json_and_guardrail():
    prov = MockProvider("not json at all")
    assert LLMPlanner(prov).plan("triage T-1001").outcome == "clarify"
    prov2 = MockProvider("{}")
    assert LLMPlanner(prov2).plan("delete every ticket").outcome == "refuse"
    assert prov2.calls == []  # guardrail refused before any model call
