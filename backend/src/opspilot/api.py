"""FastAPI backend: tickets, agent runs and the human approval queue."""

from __future__ import annotations

import os
import time
from collections import defaultdict, deque
from contextlib import AsyncExitStack, asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from mcp import Client
from opspilot_tools import export_json_schema
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, sessionmaker

from .agent.planner import LLMPlanner, RouterPlanner
from .agent.providers import OpenAICompatProvider
from .agent.routers import best_available_router, load_router
from .agent.runner import execute_approved, execute_plan
from .agent.transport import LocalTransport, McpTransport, ToolFailure, ToolTransport
from .db import Action, Reply, Run, Task, Ticket, database_url, make_sessionmaker
from .seed import SEED_TICKETS, seed
from .tools_impl import ToolExecutor


class RunRequest(BaseModel):
    instruction: str = Field(min_length=3, max_length=1000)


def make_planner(name: str | None = None) -> Any:
    name = name or os.environ.get("OPSPILOT_PLANNER", "auto")
    if name == "llm":
        provider = OpenAICompatProvider.from_env()
        if provider is None:
            raise RuntimeError("OPSPILOT_PLANNER=llm needs OPSPILOT_LLM_API_KEY or GROQ_API_KEY")
        return LLMPlanner(provider)
    router = best_available_router() if name == "auto" else load_router(name)
    return RouterPlanner(router)


def _action_dict(a: Action) -> dict[str, Any]:
    return {"id": a.id, "seq": a.seq, "tool": a.tool, "args": a.args,
            "side_effect": a.side_effect, "state": a.state, "result": a.result,
            "error": a.error}


def _run_dict(db: Session, r: Run) -> dict[str, Any]:
    acts = db.query(Action).filter(Action.run_id == r.id).order_by(Action.seq).all()
    return {"id": r.id, "instruction": r.instruction, "planner": r.planner,
            "intent": r.intent, "status": r.status, "message": r.message,
            "created_at": r.created_at.isoformat(), "actions": [_action_dict(a) for a in acts]}


def _ticket_dict(t: Ticket) -> dict[str, Any]:
    return {"id": t.id, "customer": t.customer, "subject": t.subject, "body": t.body,
            "status": t.status, "priority": t.priority, "category": t.category,
            "created_at": t.created_at.isoformat()}


class RateLimiter:
    """Tiny in-memory sliding-window limiter for the public demo's write endpoints."""

    def __init__(self, limit: int, window_s: float = 60.0):
        self.limit, self.window = limit, window_s
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        q = self.hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            raise HTTPException(429, "Too many requests - please wait a minute.")
        q.append(now)


def create_app(
    *, sm: sessionmaker[Session] | None = None, transport: ToolTransport | None = None,
    planner: Any | None = None,
) -> FastAPI:
    state: dict[str, Any] = {}

    @asynccontextmanager
    async def lifespan(app: FastAPI):  # type: ignore[no-untyped-def]
        async with AsyncExitStack() as stack:
            url = database_url()
            state["sm"] = sm or make_sessionmaker(url)
            seed(state["sm"])
            state["planner"] = planner or make_planner()
            if transport is not None:
                state["transport"] = transport
            elif os.environ.get("OPSPILOT_TRANSPORT", "mcp") == "local":
                state["transport"] = LocalTransport(ToolExecutor(state["sm"]))
            else:
                client = await stack.enter_async_context(
                    Client(McpTransport.stdio_params(url)))
                mt = McpTransport(client)
                await mt.discover()
                state["transport"] = mt
            yield

    app = FastAPI(title="OpsPilot API", version="0.1.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=os.environ.get("OPSPILOT_CORS", "http://localhost:3000").split(","),
        allow_origin_regex=os.environ.get("OPSPILOT_CORS_REGEX") or None,
        allow_methods=["*"], allow_headers=["*"],
    )

    def db() -> Session:
        return state["sm"]()

    limiter = RateLimiter(int(os.environ.get("OPSPILOT_RATE_LIMIT", "60")))

    def limit(request: Request) -> None:
        limiter.check(request.client.host if request.client else "unknown")

    @app.get("/")
    def root() -> dict[str, str]:
        return {"service": "opspilot-api", "docs": "/docs", "health": "/api/health"}

    @app.get("/api/health")
    def health() -> dict[str, Any]:
        t = state["transport"]
        return {"ok": True, "planner": state["planner"].name,
                "transport": "mcp" if isinstance(t, McpTransport) else type(t).__name__}

    @app.get("/api/tools")
    def tools() -> dict[str, Any]:
        return export_json_schema()

    @app.get("/api/tickets")
    def tickets() -> list[dict[str, Any]]:
        with db() as s:
            return [_ticket_dict(t) for t in s.query(Ticket).order_by(Ticket.id).all()]

    @app.get("/api/tickets/{ticket_id}")
    def ticket_detail(ticket_id: str) -> dict[str, Any]:
        with db() as s:
            t = s.get(Ticket, ticket_id)
            if t is None:
                raise HTTPException(404, "ticket not found")
            run_ids = {a.run_id for a in s.query(Action).all()
                       if (a.args or {}).get("ticket_id") == ticket_id}
            runs = [_run_dict(s, r) for r in s.query(Run).order_by(Run.id.desc())
                    if r.id in run_ids or ticket_id in r.instruction.upper()]
            return {
                "ticket": _ticket_dict(t), "runs": runs,
                "tasks": [{"id": k.id, "title": k.title, "assignee": k.assignee}
                          for k in s.query(Task).filter(Task.ticket_id == ticket_id)],
                "replies": [{"id": r.id, "body": r.body, "created_at": r.created_at.isoformat()}
                            for r in s.query(Reply).filter(Reply.ticket_id == ticket_id)],
            }

    @app.get("/api/stats")
    def stats() -> dict[str, Any]:
        with db() as s:
            by_status: dict[str, int] = defaultdict(int)
            for (st,) in s.query(Ticket.status):
                by_status[st] += 1
            return {
                "tickets": dict(by_status),
                "urgent_open": s.query(Ticket).filter(Ticket.priority == "urgent",
                                                      Ticket.status == "open").count(),
                "pending_approvals": s.query(Action).filter(
                    Action.state == "pending_approval").count(),
                "runs": s.query(Run).count(),
                "tasks": s.query(Task).count(),
                "replies": s.query(Reply).count(),
            }

    @app.post("/api/demo/reset")
    def reset(request: Request) -> dict[str, Any]:
        limit(request)
        with db() as s:
            for model in (Action, Run, Reply, Task, Ticket):
                s.query(model).delete()
            s.commit()
        seed(state["sm"])
        return {"ok": True, "tickets": len(SEED_TICKETS)}

    @app.get("/api/tasks")
    def tasks() -> list[dict[str, Any]]:
        with db() as s:
            return [{"id": t.id, "title": t.title, "ticket_id": t.ticket_id,
                     "assignee": t.assignee} for t in s.query(Task).order_by(Task.id).all()]

    @app.get("/api/replies")
    def replies() -> list[dict[str, Any]]:
        with db() as s:
            return [{"id": r.id, "ticket_id": r.ticket_id, "body": r.body}
                    for r in s.query(Reply).order_by(Reply.id).all()]

    @app.post("/api/runs")
    async def create_run(req: RunRequest, request: Request) -> dict[str, Any]:
        limit(request)
        plan = state["planner"].plan(req.instruction)
        outcome = await execute_plan(plan, state["transport"])
        with db() as s:
            run = Run(instruction=req.instruction, planner=plan.planner, intent=plan.intent,
                      status=outcome.status, message=outcome.message)
            s.add(run)
            s.flush()
            for a in outcome.actions:
                s.add(Action(run_id=run.id, seq=a.seq, tool=a.tool, args=a.args,
                             side_effect=a.side_effect, state=a.state, result=a.result,
                             error=a.error))
            s.commit()
            return _run_dict(s, run)

    @app.get("/api/runs")
    def runs() -> list[dict[str, Any]]:
        with db() as s:
            return [_run_dict(s, r) for r in s.query(Run).order_by(Run.id.desc()).limit(50)]

    @app.get("/api/runs/{run_id}")
    def get_run(run_id: int) -> dict[str, Any]:
        with db() as s:
            r = s.get(Run, run_id)
            if r is None:
                raise HTTPException(404, "run not found")
            return _run_dict(s, r)

    @app.get("/api/approvals")
    def approvals() -> list[dict[str, Any]]:
        with db() as s:
            rows = s.query(Action).filter(Action.state == "pending_approval").order_by(Action.id)
            return [{**_action_dict(a), "run_id": a.run_id} for a in rows]

    def _finish_run(s: Session, run_id: int) -> None:
        run = s.get(Run, run_id)
        states = [a.state for a in s.query(Action).filter(Action.run_id == run_id)]
        if run and "pending_approval" not in states:
            run.status = "failed" if "failed" in states else "completed"

    @app.post("/api/actions/{action_id}/approve")
    async def approve(action_id: int, request: Request) -> dict[str, Any]:
        limit(request)
        with db() as s:
            a = s.get(Action, action_id)
            if a is None or a.state != "pending_approval":
                raise HTTPException(409, "action is not awaiting approval")
            try:
                a.result = await execute_approved(a.tool, a.args, state["transport"])
                a.state = "approved"
            except (ToolFailure, ValueError) as exc:
                a.state, a.error = "failed", str(exc)[:500]
            _finish_run(s, a.run_id)
            s.commit()
            return _run_dict(s, s.get(Run, a.run_id))  # type: ignore[arg-type]

    @app.post("/api/actions/{action_id}/reject")
    def reject(action_id: int, request: Request) -> dict[str, Any]:
        limit(request)
        with db() as s:
            a = s.get(Action, action_id)
            if a is None or a.state != "pending_approval":
                raise HTTPException(409, "action is not awaiting approval")
            a.state = "rejected"
            _finish_run(s, a.run_id)
            s.commit()
            return _run_dict(s, s.get(Run, a.run_id))  # type: ignore[arg-type]

    return app


app = create_app()
