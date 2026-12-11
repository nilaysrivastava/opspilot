"""Approval-gated execution of a Plan.

Read-only calls run immediately. Side-effecting calls are *never* executed here; they are
returned as `pending_approval` and only run through `execute_approved()` after a human
approves them. `$tool.field` references are resolved from earlier results.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from opspilot_tools import ToolCallError, validate_call

from .planner import REF, Plan
from .transport import ToolFailure, ToolTransport


@dataclass
class ActionRecord:
    seq: int
    tool: str
    args: dict[str, Any]
    side_effect: bool
    state: str  # executed | pending_approval | failed | skipped
    result: dict[str, Any] | None = None
    error: str | None = None


@dataclass
class RunOutcome:
    status: str  # completed | awaiting_approval | refused | needs_clarification | failed
    actions: list[ActionRecord] = field(default_factory=list)
    message: str = ""


def resolve_refs(args: dict[str, Any], results: dict[str, dict[str, Any]]) -> dict[str, Any]:
    out = {}
    for k, v in args.items():
        m = REF.match(v) if isinstance(v, str) else None
        if m:
            tool, key = m.groups()
            if tool not in results or key not in results[tool]:
                raise ToolFailure(f"unresolved reference {v}")
            out[k] = results[tool][key]
        else:
            out[k] = v
    return out


async def execute_plan(plan: Plan, transport: ToolTransport) -> RunOutcome:
    if plan.outcome == "refuse":
        return RunOutcome("refused", message=plan.message)
    if plan.outcome == "clarify" or not plan.calls:
        return RunOutcome("needs_clarification", message=plan.message)
    results: dict[str, dict[str, Any]] = {}
    actions: list[ActionRecord] = []
    failed = False
    for i, call in enumerate(plan.calls):
        rec = ActionRecord(i, call.tool, dict(call.args), call.side_effect, "skipped")
        actions.append(rec)
        if failed:
            continue
        try:
            rec.args = resolve_refs(call.args, results)
            validate_call(call.tool, rec.args)
        except (ToolFailure, ToolCallError) as exc:
            rec.state, rec.error, failed = "failed", str(exc)[:500], True
            continue
        if call.side_effect:
            rec.state = "pending_approval"
            continue
        try:
            rec.result = await transport.call(call.tool, rec.args)
            results[call.tool] = rec.result
            rec.state = "executed"
        except ToolFailure as exc:
            rec.state, rec.error, failed = "failed", str(exc)[:500], True
    if failed:
        status = "failed"
    elif any(a.state == "pending_approval" for a in actions):
        status = "awaiting_approval"
    else:
        status = "completed"
    return RunOutcome(status, actions, plan.message)


async def execute_approved(tool: str, args: dict[str, Any],
                           transport: ToolTransport) -> dict[str, Any]:
    """Run a single side-effecting call after explicit human approval."""
    validate_call(tool, args)
    return await transport.call(tool, args)
