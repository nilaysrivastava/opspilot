"""FastAPI backend: tickets, agent runs and the human approval queue."""

from __future__ import annotations

import os
import time
from collections import defaultdict, deque
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager
from threading import Lock
from typing import Any, cast

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from mcp import Client
from opspilot_tools import export_json_schema
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, sessionmaker
from starlette.middleware.base import RequestResponseEndpoint

from .agent.planner import LLMPlanner, RouterPlanner
from .agent.providers import OpenAICompatProvider
from .agent.routers import best_available_router, load_router
from .agent.runner import execute_approved, execute_plan
from .agent.transport import LocalTransport, McpTransport, ToolFailure, ToolTransport
from .db import Action, Reply, Run, Task, Ticket, database_url, make_sessionmaker
from .demo import SESSION_COOKIE, SESSION_TTL, DemoWorkspaces, Workspace
from .seed import SEED_TICKETS, add_sample_tickets, seed
from .tools_impl import ToolExecutor, matching_tickets

_EDITABLE_FIELDS = ("status", "priority", "category")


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
    return {"id": a.id, "seq": a.seq, "tool": a.tool,
            "args": {k: v for k, v in a.args.items() if k != "_review"},
            "side_effect": a.side_effect, "state": a.state, "result": a.result,
            "error": a.error, "review": (a.args or {}).get("_review")}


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
        self.lock = Lock()
        self.next_sweep = 0.0

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window
        with self.lock:
            if now >= self.next_sweep:
                self.hits = defaultdict(deque, {
                    k: q for k, q in self.hits.items() if q and q[-1] > cutoff
                })
                self.next_sweep = now + self.window
            q = self.hits[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= self.limit:
                raise HTTPException(429, "Too many requests - please wait a minute.")
            q.append(now)


def create_app(
    *, sm: sessionmaker[Session] | None = None, transport: ToolTransport | None = None,
    planner: Any | None = None, demo_sessions: bool | None = None,
) -> FastAPI:
    state: dict[str, Any] = {}

    isolated = (
        demo_sessions if demo_sessions is not None else
        sm is None and transport is None and os.environ.get("OPSPILOT_DEMO_SESSIONS", "1") == "1"
    )
    use_local = os.environ.get("OPSPILOT_TRANSPORT", "mcp") == "local"

    @asynccontextmanager
    async def connect(url: str) -> AsyncIterator[McpTransport]:
        async with Client(McpTransport.stdio_params(url)) as client:
            mt = McpTransport(client)
            await mt.discover()
            yield mt

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        async with AsyncExitStack() as stack:
            state["planner"] = planner or make_planner()
            if isolated:
                workspaces = DemoWorkspaces()
                state["workspaces"] = workspaces
                stack.callback(workspaces.close)
            else:
                url = database_url()
                state["sm"] = sm or make_sessionmaker(url)
                seed(state["sm"])
                state["transport"] = transport or (
                    LocalTransport(ToolExecutor(state["sm"])) if use_local
                    else await stack.enter_async_context(connect(url))
                )
            yield

    app = FastAPI(title="OpsPilot API", version="0.1.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=os.environ.get("OPSPILOT_CORS", "http://localhost:3000").split(","),
        allow_origin_regex=os.environ.get("OPSPILOT_CORS_REGEX") or None,
        allow_methods=["*"], allow_headers=["*"],
    )

    @app.middleware("http")
    async def scope_workspace(request: Request, call_next: RequestResponseEndpoint) -> Response:
        path = request.url.path
        if not isolated or not path.startswith("/api/") or path in {
            "/api/health", "/api/tools", "/api/demo/session",
        } or request.method == "OPTIONS":
            return await call_next(request)
        token = request.cookies.get(SESSION_COOKIE)
        workspace = state["workspaces"].get(token)
        if workspace is None:
            return JSONResponse({"detail": "Demo session expired. Reload to start a new session."},
                                status_code=428, headers={"Cache-Control": "no-store"})
        request.state.workspace = workspace
        workspace.active += 1
        try:
            if request.method == "POST":
                async with workspace.writes:
                    response = await call_next(request)
            else:
                response = await call_next(request)
            response.headers["Cache-Control"] = "private, no-store"
            return response
        finally:
            workspace.active -= 1
            workspace.last_used = time.monotonic()

    def db(request: Request) -> Session:
        factory = request.state.workspace.db if isolated else state["sm"]
        return cast(Session, factory())

    @asynccontextmanager
    async def tools_for(request: Request) -> AsyncIterator[ToolTransport]:
        if not isolated:
            yield state["transport"]
        else:
            workspace: Workspace = request.state.workspace
            if use_local:
                yield LocalTransport(ToolExecutor(workspace.db))
            else:
                async with connect(workspace.url) as mt:
                    yield mt

    limiter = RateLimiter(int(os.environ.get("OPSPILOT_RATE_LIMIT", "60")))
    session_limiter = RateLimiter(60)

    def limit(request: Request) -> None:
        token = request.cookies.get(SESSION_COOKIE) if isolated else None
        limiter.check(token or (request.client.host if request.client else "unknown"))

    @app.post("/api/demo/session")
    async def demo_session(request: Request, response: Response) -> dict[str, Any]:
        if isolated:
            workspaces: DemoWorkspaces = state["workspaces"]
            token = request.cookies.get(SESSION_COOKIE)
            if token is None or workspaces.get(token) is None:
                session_limiter.check(request.client.host if request.client else "unknown")
                token = workspaces.create()
            response.set_cookie(
                SESSION_COOKIE, token, max_age=SESSION_TTL, httponly=True, samesite="strict",
                secure=(os.environ.get("OPSPILOT_SECURE_COOKIE") == "1"
                        or request.url.scheme == "https"),
                path="/api",
            )
        response.headers["Cache-Control"] = "private, no-store"
        return health()

    @app.get("/")
    def root() -> dict[str, str]:
        return {"service": "opspilot-api", "docs": "/docs", "health": "/api/health"}

    @app.get("/api/health")
    def health() -> dict[str, Any]:
        t = state.get("transport")
        label = ("LocalTransport" if use_local else "mcp") if isolated else (
            "mcp" if isinstance(t, McpTransport) else type(t).__name__
        )
        return {"ok": True, "planner": state["planner"].name, "transport": label}

    @app.get("/api/tools")
    def tools() -> dict[str, Any]:
        return export_json_schema()

    @app.get("/api/tickets")
    def tickets(
        request: Request, q: str = Query(default="", max_length=300),
        status: str | None = None, priority: str | None = None,
    ) -> list[dict[str, Any]]:
        with db(request) as s:
            return [_ticket_dict(t) for t in matching_tickets(
                s, q, status=status, priority=priority,
            )]

    @app.get("/api/tickets/{ticket_id}")
    def ticket_detail(ticket_id: str, request: Request) -> dict[str, Any]:
        with db(request) as s:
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
    def stats(request: Request) -> dict[str, Any]:
        with db(request) as s:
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
        with db(request) as s:
            for model in (Action, Run, Reply, Task, Ticket):
                s.query(model).delete()
            add_sample_tickets(s)
            s.commit()
        return {"ok": True, "tickets": len(SEED_TICKETS)}

    @app.get("/api/tasks")
    def tasks(request: Request) -> list[dict[str, Any]]:
        with db(request) as s:
            return [{"id": t.id, "title": t.title, "ticket_id": t.ticket_id,
                     "assignee": t.assignee} for t in s.query(Task).order_by(Task.id).all()]

    @app.get("/api/replies")
    def replies(request: Request) -> list[dict[str, Any]]:
        with db(request) as s:
            return [{"id": r.id, "ticket_id": r.ticket_id, "body": r.body}
                    for r in s.query(Reply).order_by(Reply.id).all()]

    @app.post("/api/runs")
    async def create_run(req: RunRequest, request: Request) -> dict[str, Any]:
        limit(request)
        plan = state["planner"].plan(req.instruction)
        async with tools_for(request) as scoped_tools:
            outcome = await execute_plan(plan, scoped_tools)
        with db(request) as s:
            run = Run(instruction=req.instruction, planner=plan.planner, intent=plan.intent,
                      status=outcome.status, message=outcome.message)
            s.add(run)
            s.flush()
            for a in outcome.actions:
                args = dict(a.args)
                if a.state == "pending_approval" and isinstance(args.get("ticket_id"), str):
                    ticket = s.get(Ticket, args["ticket_id"])
                    if ticket is not None:
                        args["_review"] = {k: getattr(ticket, k) for k in (
                            "subject", "customer", *_EDITABLE_FIELDS,
                        )}
                        if a.tool == "update_ticket":
                            for key in _EDITABLE_FIELDS:
                                if key in args and args[key] == getattr(ticket, key):
                                    del args[key]
                            if not any(key in args for key in _EDITABLE_FIELDS):
                                a.state = "skipped"
                                a.result = {"message": "The ticket already has these values."}
                s.add(Action(run_id=run.id, seq=a.seq, tool=a.tool, args=args,
                             side_effect=a.side_effect, state=a.state, result=a.result,
                             error=a.error))
            if run.status == "awaiting_approval" and not any(
                a.state == "pending_approval" for a in outcome.actions
            ):
                run.status = "completed"
                run.message = "The ticket already has the proposed values. Nothing changed."
            s.commit()
            return _run_dict(s, run)

    @app.get("/api/runs")
    def runs(request: Request) -> list[dict[str, Any]]:
        with db(request) as s:
            return [_run_dict(s, r) for r in s.query(Run).order_by(Run.id.desc()).limit(50)]

    @app.get("/api/runs/{run_id}")
    def get_run(run_id: int, request: Request) -> dict[str, Any]:
        with db(request) as s:
            r = s.get(Run, run_id)
            if r is None:
                raise HTTPException(404, "run not found")
            return _run_dict(s, r)

    @app.get("/api/approvals")
    def approvals(request: Request) -> list[dict[str, Any]]:
        with db(request) as s:
            rows = s.query(Action).filter(Action.state == "pending_approval").order_by(Action.id)
            return [{**_action_dict(a), "run_id": a.run_id} for a in rows]

    def _finish_run(s: Session, run_id: int) -> None:
        run = s.get(Run, run_id)
        states = [a.state for a in s.query(Action).filter(Action.run_id == run_id)]
        if not run or "pending_approval" in states:
            return
        if "failed" in states:
            run.status = "failed"
        elif "rejected" in states:
            run.status = "partially_applied" if "approved" in states else "rejected"
        else:
            run.status = "completed"

    @app.post("/api/actions/{action_id}/approve")
    async def approve(action_id: int, request: Request) -> dict[str, Any]:
        limit(request)
        with db(request) as s:
            a = s.get(Action, action_id)
            if a is None or a.state != "pending_approval":
                raise HTTPException(409, "action is not awaiting approval")
            try:
                args = {k: v for k, v in a.args.items() if k != "_review"}
                before = a.args.get("_review")
                if a.tool == "update_ticket" and before:
                    ticket = s.get(Ticket, args["ticket_id"])
                    if ticket is None or any(
                        key in args and getattr(ticket, key) != before[key]
                        for key in _EDITABLE_FIELDS
                    ):
                        raise ToolFailure(
                            "This ticket changed after the proposal. Run the request again."
                        )
                async with tools_for(request) as scoped_tools:
                    a.result = await execute_approved(a.tool, args, scoped_tools)
                a.state = "approved"
            except (ToolFailure, ValueError) as exc:
                a.state, a.error = "failed", str(exc)[:500]
            _finish_run(s, a.run_id)
            s.commit()
            return _run_dict(s, s.get(Run, a.run_id))  # type: ignore[arg-type]

    @app.post("/api/actions/{action_id}/reject")
    def reject(action_id: int, request: Request) -> dict[str, Any]:
        limit(request)
        with db(request) as s:
            a = s.get(Action, action_id)
            if a is None or a.state != "pending_approval":
                raise HTTPException(409, "action is not awaiting approval")
            a.state = "rejected"
            _finish_run(s, a.run_id)
            s.commit()
            return _run_dict(s, s.get(Run, a.run_id))  # type: ignore[arg-type]

    return app


app = create_app()
