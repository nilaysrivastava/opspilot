"""Typed input contracts for every OpsPilot tool.

These Pydantic models are the single source of truth for tool arguments. The same
classes validate requests in the FastAPI backend, generate the MCP server's tool
schemas, validate LLM-proposed tool calls in the agent, and score calls in the
evaluation harness. `export_json_schema()` writes them for the TypeScript frontend.
"""

from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field


class Category(StrEnum):
    billing = "billing"
    bug = "bug"
    account = "account"
    feature_request = "feature_request"
    how_to = "how_to"


class Priority(StrEnum):
    low = "low"
    medium = "medium"
    high = "high"
    urgent = "urgent"


class Status(StrEnum):
    open = "open"
    pending = "pending"
    resolved = "resolved"
    closed = "closed"


class Tone(StrEnum):
    friendly = "friendly"
    formal = "formal"
    apologetic = "apologetic"


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


TICKET_ID = Field(pattern=r"^T-\d{3,6}$", description="Ticket id such as T-1001")


class SearchTicketsInput(_Strict):
    query: str = Field(default="", max_length=200, description="Free-text search over subject/body")
    status: Status | None = Field(default=None, description="Optional status filter")
    limit: int = Field(default=10, ge=1, le=50)


class GetTicketInput(_Strict):
    ticket_id: str = TICKET_ID


class ClassifyTicketInput(_Strict):
    ticket_id: str = TICKET_ID


class DraftReplyInput(_Strict):
    ticket_id: str = TICKET_ID
    tone: Tone = Tone.friendly


class CreateTaskInput(_Strict):
    title: str = Field(min_length=3, max_length=160)
    ticket_id: str | None = Field(default=None, pattern=r"^T-\d{3,6}$")
    assignee: str | None = Field(default=None, max_length=60)


class UpdateTicketInput(_Strict):
    ticket_id: str = TICKET_ID
    status: Status | None = None
    priority: Priority | None = None
    category: Category | None = None


class SendReplyInput(_Strict):
    ticket_id: str = TICKET_ID
    body: str = Field(min_length=1, max_length=4000)
