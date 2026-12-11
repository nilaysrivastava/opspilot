import anyio
from opspilot.agent.planner import Plan, ProposedCall, RouterPlanner
from opspilot.agent.routers import KeywordRouter
from opspilot.agent.runner import execute_approved, execute_plan
from opspilot.agent.transport import LocalTransport
from opspilot.db import Reply, Ticket


def run(coro_fn, *a):
    return anyio.run(coro_fn, *a)


def test_side_effects_wait_for_approval(sm, executor):
    plan = RouterPlanner(KeywordRouter()).plan("triage T-1006")
    out = run(execute_plan, plan, LocalTransport(executor))
    assert out.status == "awaiting_approval"
    states = [a.state for a in out.actions]
    assert states == ["executed", "executed", "pending_approval"]
    pending = out.actions[2]
    assert pending.args == {"ticket_id": "T-1006", "category": "bug", "priority": "urgent"}
    with sm() as db:
        assert db.get(Ticket, "T-1006").priority is None  # nothing changed yet
    run(execute_approved, pending.tool, pending.args, LocalTransport(executor))
    with sm() as db:
        assert db.get(Ticket, "T-1006").priority == "urgent"


def test_draft_is_resolved_into_send(sm, executor):
    plan = RouterPlanner(KeywordRouter()).plan("reply to T-1003 and apologise")
    out = run(execute_plan, plan, LocalTransport(executor))
    send = out.actions[2]
    assert send.state == "pending_approval" and "sorry" in send.args["body"].lower()
    with sm() as db:
        assert db.query(Reply).count() == 0


def test_failure_stops_plan(executor):
    plan = Plan("act", "triage_ticket", [ProposedCall("get_ticket", {"ticket_id": "T-9999"}),
                                         ProposedCall("classify_ticket",
                                                      {"ticket_id": "T-9999"})])
    out = run(execute_plan, plan, LocalTransport(executor))
    assert out.status == "failed"
    assert [a.state for a in out.actions] == ["failed", "skipped"]


def test_unresolved_reference_fails(executor):
    plan = Plan("act", "x", [ProposedCall("send_reply", {"ticket_id": "T-1001",
                                                          "body": "$draft_reply.draft"})])
    out = run(execute_plan, plan, LocalTransport(executor))
    assert out.status == "failed" and "unresolved" in out.actions[0].error


def test_refuse_and_clarify(executor):
    t = LocalTransport(executor)
    assert run(execute_plan, Plan("refuse", None, message="no"), t).status == "refused"
    assert run(execute_plan, Plan("clarify", None), t).status == "needs_clarification"
