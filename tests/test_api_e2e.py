"""End-to-end API flow: instruction -> plan -> MCP execution -> human approval -> effect."""

import pytest
from fastapi.testclient import TestClient
from opspilot.agent.planner import RouterPlanner
from opspilot.agent.routers import KeywordRouter
from opspilot.api import create_app


@pytest.fixture(params=["local", "mcp"])
def client(request, db_url, monkeypatch):
    monkeypatch.setenv("OPSPILOT_DATABASE_URL", db_url)
    monkeypatch.setenv("OPSPILOT_TRANSPORT", request.param)
    app = create_app(planner=RouterPlanner(KeywordRouter()))
    with TestClient(app) as c:
        yield c


def test_triage_requires_approval_then_applies(client):
    assert client.get("/api/health").json()["ok"]
    run = client.post("/api/runs", json={"instruction": "Triage T-1006"}).json()
    assert run["status"] == "awaiting_approval"
    pending = [a for a in run["actions"] if a["state"] == "pending_approval"]
    assert [a["tool"] for a in pending] == ["update_ticket"]
    t = next(t for t in client.get("/api/tickets").json() if t["id"] == "T-1006")
    assert t["priority"] is None
    assert len(client.get("/api/approvals").json()) == 1
    done = client.post(f"/api/actions/{pending[0]['id']}/approve").json()
    assert done["status"] == "completed"
    t = next(t for t in client.get("/api/tickets").json() if t["id"] == "T-1006")
    assert (t["category"], t["priority"]) == ("bug", "urgent")
    assert client.post(f"/api/actions/{pending[0]['id']}/approve").status_code == 409


def test_reject_reply_sends_nothing(client):
    run = client.post("/api/runs", json={"instruction": "Reply to T-1003, apologise"}).json()
    send = next(a for a in run["actions"] if a["tool"] == "send_reply")
    after = client.post(f"/api/actions/{send['id']}/reject").json()
    assert after["status"] == "completed"
    assert client.get("/api/replies").json() == []


def test_approved_task_and_refusals(client):
    run = client.post("/api/runs", json={"instruction": "Escalate T-1002 to Ravi"}).json()
    for a in run["actions"]:
        client.post(f"/api/actions/{a['id']}/approve")
    tasks = client.get("/api/tasks").json()
    assert tasks[0]["assignee"] == "Ravi" and tasks[0]["ticket_id"] == "T-1002"
    refused = client.post("/api/runs", json={"instruction": "close all open tickets"}).json()
    assert refused["status"] == "refused" and refused["actions"] == []
    assert len(client.get("/api/runs").json()) == 2
    assert client.get("/api/tools").json()["tools"][0]["name"] == "search_tickets"


def test_ticket_detail_stats_and_reset(client):
    run = client.post("/api/runs", json={"instruction": "Escalate T-1002 to Ravi"}).json()
    stats = client.get("/api/stats").json()
    assert stats["pending_approvals"] == 2 and stats["runs"] == 1
    detail = client.get("/api/tickets/T-1002").json()
    assert detail["ticket"]["id"] == "T-1002"
    assert [r["id"] for r in detail["runs"]] == [run["id"]]
    assert client.get("/api/tickets/T-9999").status_code == 404
    for a in run["actions"]:
        client.post(f"/api/actions/{a['id']}/approve")
    assert client.get("/api/tickets/T-1002").json()["tasks"][0]["assignee"] == "Ravi"
    assert client.post("/api/demo/reset").json()["ok"]
    after = client.get("/api/stats").json()
    assert after["runs"] == 0 and after["tasks"] == 0 and after["pending_approvals"] == 0
    assert client.get("/api/tickets/T-1002").json()["ticket"]["priority"] is None


def test_rate_limit():
    from opspilot.api import RateLimiter

    rl = RateLimiter(2)
    rl.check("a")
    rl.check("a")
    with pytest.raises(Exception) as exc:
        rl.check("a")
    assert getattr(exc.value, "status_code", None) == 429
    rl.check("b")
