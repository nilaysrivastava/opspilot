"""Tool registry: names, descriptions, input models and side-effect flags."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from pydantic import BaseModel, ValidationError

from . import schemas as s


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    input_model: type[BaseModel]
    side_effect: bool  # True => requires human approval before execution

    def json_schema(self) -> dict[str, Any]:
        return self.input_model.model_json_schema()


TOOLS: tuple[ToolSpec, ...] = (
    ToolSpec("search_tickets", "Search support tickets by text and/or status.",
             s.SearchTicketsInput, False),
    ToolSpec("get_ticket", "Fetch one ticket with its full body.", s.GetTicketInput, False),
    ToolSpec("classify_ticket", "Predict a ticket's category and priority.",
             s.ClassifyTicketInput, False),
    ToolSpec("draft_reply", "Draft (but do not send) a reply to a ticket.",
             s.DraftReplyInput, False),
    ToolSpec("create_task", "Create an internal follow-up task, optionally linked to a ticket.",
             s.CreateTaskInput, True),
    ToolSpec("update_ticket", "Change a ticket's status, priority and/or category.",
             s.UpdateTicketInput, True),
    ToolSpec("send_reply", "Send a reply to the customer on a ticket.", s.SendReplyInput, True),
)

REGISTRY: dict[str, ToolSpec] = {t.name: t for t in TOOLS}


class ToolCallError(ValueError):
    pass


def validate_call(name: str, args: dict[str, Any]) -> BaseModel:
    """Validate a proposed tool call; raises ToolCallError for unknown tools or bad args."""
    spec = REGISTRY.get(name)
    if spec is None:
        raise ToolCallError(f"unknown tool: {name}")
    try:
        return spec.input_model.model_validate(args)
    except ValidationError as exc:
        raise ToolCallError(f"invalid arguments for {name}: {exc.errors()}") from exc


def requires_approval(name: str) -> bool:
    spec = REGISTRY.get(name)
    return True if spec is None else spec.side_effect


def export_json_schema(path: str | Path | None = None) -> dict[str, Any]:
    doc = {
        "tools": [
            {
                "name": t.name,
                "description": t.description,
                "side_effect": t.side_effect,
                "input_schema": t.json_schema(),
            }
            for t in TOOLS
        ]
    }
    if path is not None:
        Path(path).write_text(json.dumps(doc, indent=2) + "\n")
    return doc
