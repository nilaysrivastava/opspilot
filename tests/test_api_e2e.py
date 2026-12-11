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
        assert c.post("/api/demo/session").is_success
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
    assert pending[0]["review"]["priority"] is None
    assert pending[0]["review"]["subject"].startswith("Production outage")
    assert client.post(f"/api/actions/{pending[0]['id']}/approve").status_code == 409


def test_reject_reply_sends_nothing(client):
    run = client.post("/api/runs", json={"instruction": "Reply to T-1003, apologise"}).json()
    send = next(a for a in run["actions"] if a["tool"] == "send_reply")
    after = client.post(f"/api/actions/{send['id']}/reject").json()
    assert after["status"] == "rejected"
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


def test_refund_search_matches_queue_and_ranks_subject_first(client):
    for word in ("refund", "refunds"):
        queue = client.get("/api/tickets", params={"q": word, "status": "open"}).json()
        assert [ticket["id"] for ticket in queue] == ["T-1007", "T-1001"]
        run = client.post("/api/runs", json={
            "instruction": f"Find open tickets about {word}",
        }).json()
        hits = run["actions"][0]["result"]["tickets"]
        assert [ticket["id"] for ticket in hits] == ["T-1007", "T-1001"]
    assert client.get("/api/tickets", params={"q": "T-1007", "status": "closed"}).json() == []
    queue = client.get("/api/tickets", params={"q": "T-1007"}).json()
    assert [ticket["id"] for ticket in queue] == ["T-1007"]


def test_demo_sessions_isolate_workspaces_and_reset(client):
    first = dict(client.cookies)
    client.cookies.clear()
    assert client.get("/api/runs").status_code == 428
    response = client.post("/api/demo/session")
    assert "HttpOnly" in response.headers["Set-Cookie"]
    assert response.status_code == 200
    second = dict(client.cookies)

    proposal = client.post("/api/runs", json={"instruction": "Triage T-1006"}).json()
    action_id = proposal["actions"][-1]["id"]
    run_id = proposal["id"]

    client.cookies = first
    assert client.get(f"/api/runs/{run_id}").status_code == 404
    assert client.post(f"/api/actions/{action_id}/approve").status_code == 409
    assert client.get("/api/approvals").json() == []
    assert client.post("/api/demo/reset").is_success

    client.cookies = second
    assert client.get(f"/api/runs/{run_id}").status_code == 200
    assert client.post(f"/api/actions/{action_id}/approve").is_success
    assert client.get("/api/tickets/T-1006").json()["ticket"]["priority"] == "urgent"
    assert client.post("/api/demo/reset").is_success
    assert client.get(f"/api/runs/{run_id}").status_code == 404
    new_run = client.post("/api/runs", json={"instruction": "Triage T-1006"}).json()
    assert new_run["id"] > run_id
    assert new_run["actions"][-1]["id"] > action_id

    client.cookies = first
    assert client.get("/api/stats").json()["runs"] == 0
    assert client.get("/api/tickets/T-1006").json()["ticket"]["priority"] is None


def test_repeated_triage_skips_unchanged_ticket(client):
    command = {"instruction": "Triage T-1006"}
    first = client.post("/api/runs", json=command).json()
    second = client.post("/api/runs", json=command).json()
    first_id, second_id = [r["actions"][-1]["id"] for r in (first, second)]
    assert client.post(f"/api/actions/{first_id}/approve").json()["status"] == "completed"
    stale = client.post(f"/api/actions/{second_id}/approve").json()
    assert stale["status"] == "failed"
    assert "changed after the proposal" in stale["actions"][-1]["error"]
    repeat = client.post("/api/runs", json=command).json()
    assert repeat["status"] == "completed" and repeat["actions"][-1]["state"] == "skipped"
    assert client.get("/api/approvals").json() == []
