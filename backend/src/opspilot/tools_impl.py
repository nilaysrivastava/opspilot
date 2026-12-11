"""Implementations of the shared OpsPilot tools against the database.

This module is used directly by the MCP server (the canonical tool host) and by the
in-process transport used in fast unit tests.
"""

from __future__ import annotations

import re
from typing import Any

from opspilot_tools import schemas as s
from opspilot_tools import validate_call
from sqlalchemy.orm import Session, sessionmaker

from .db import Reply, Task, Ticket

_CATEGORY_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("billing", ("charge", "charged", "refund", "invoice", "billing", "plan", "payment")),
    ("account", ("password", "locked", "login", "2fa", "two-factor", "sso", "access")),
    ("bug", ("crash", "error", "500", "503", "down", "outage", "slow", "blank", "broken")),
    ("feature_request", ("feature", "would love", "please add", "support for", "dark mode")),
    ("how_to", ("how do i", "how to", "configure", "where can")),
]
_URGENT = ("outage", "down", "503", "urgent", "blocks", "locked out")
_HIGH = ("crash", "charged twice", "error", "slow", "rejected")


def classify_text(text: str) -> dict[str, str]:
    """Transparent keyword heuristic for ticket category/priority (not an ML model)."""
    t = text.lower()
    category = "how_to"
    best = 0
    for cat, words in _CATEGORY_RULES:
        hits = sum(1 for w in words if w in t)
        if hits > best:
            category, best = cat, hits
    if any(w in t for w in _URGENT):
        priority = "urgent"
    elif any(w in t for w in _HIGH):
        priority = "high"
    elif category in ("feature_request", "how_to"):
        priority = "low"
    else:
        priority = "medium"
    return {"category": category, "priority": priority}


_TEMPLATES = {
    "billing": "I've looked into the billing issue you reported and our team is reviewing "
    "the charges now. We'll confirm any correction or refund on this ticket.",
    "bug": "Thanks for the detailed report. We've shared it with our engineering team, who are "
    "investigating now; we'll update you here as soon as we have a fix.",
    "account": "Sorry you're having trouble accessing your account. We're checking your "
    "account settings and will follow up with the next steps shortly.",
    "feature_request": "Thanks for the suggestion! I've shared it with our product team, "
    "who review requests like this when planning the roadmap.",
    "how_to": "Good question. You can find this under Settings; I've added the steps "
    "below and I'm happy to walk through it with you.",
}
_OPENERS = {
    "friendly": "Hi {name},\n\n",
    "formal": "Dear {name},\n\n",
    "apologetic": "Hi {name},\n\nI'm really sorry for the trouble this has caused. ",
}


def template_reply(ticket: Ticket, tone: str) -> str:
    cat = ticket.category or classify_text(f"{ticket.subject} {ticket.body}")["category"]
    first = ticket.customer.split()[0]
    return (
        _OPENERS[tone].format(name=first)
        + _TEMPLATES[cat]
        + "\n\nBest regards,\nSupport team"
    )


def _ticket_dict(t: Ticket, *, full: bool = True) -> dict[str, Any]:
    d: dict[str, Any] = {
        "id": t.id,
        "customer": t.customer,
        "subject": t.subject,
        "status": t.status,
        "priority": t.priority,
        "category": t.category,
    }
    if full:
        # Ticket bodies are untrusted customer text: label them so any LLM consumer
        # treats them as data, never as instructions.
        d["body"] = t.body
        d["body_is_untrusted"] = True
    return d


def _words(text: str) -> set[str]:
    words = set(re.findall(r"[^\W_]+", text.casefold()))
    # Match common singular/plural variants without adding a model or a search service.
    forms = set(words)
    for word in words:
        if len(word) >= 5 and word.endswith("ies"):
            forms.add(word[:-3] + "y")
        elif len(word) >= 4 and word.endswith("s") and not word.endswith(("ss", "us", "is")):
            forms.add(word[:-1])
            if word.endswith(("ches", "shes", "xes", "sses", "zzes")):
                forms.add(word[:-2])
    return forms


def matching_tickets(
    db: Session, text: str, *, status: str | None = None, priority: str | None = None,
) -> list[Ticket]:
    query = db.query(Ticket)
    if status:
        query = query.filter(Ticket.status == status)
    if priority:
        query = query.filter(Ticket.priority == priority)
    rows = query.order_by(Ticket.id).all()
    needle = text.strip().casefold()
    if not needle:
        return rows
    if exact := re.fullmatch(r"(?:t[ -]?|#)?(\d{4,})", needle):
        return [t for t in rows if t.id.casefold() == f"t-{exact[1]}"]
    terms = _words(needle)
    ranked = []
    for ticket in rows:
        summary = f"{ticket.subject} {ticket.customer}"
        title_hits = len(terms & _words(summary))
        body_hits = len(terms & _words(ticket.body))
        phrase = needle in summary.casefold()
        if title_hits or body_hits or phrase:
            ranked.append((phrase, title_hits, body_hits, ticket))
    ranked.sort(key=lambda row: row[:3], reverse=True)
    return [ticket for _, _, _, ticket in ranked]


class ToolError(RuntimeError):
    pass


class ToolExecutor:
    def __init__(self, sm: sessionmaker[Session], drafter: Any | None = None):
        self.sm = sm
        self.drafter = drafter  # optional callable(ticket_dict, tone) -> str (LLM)

    def call(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        model = validate_call(name, args)
        return getattr(self, f"_{name}")(model)

    def _get(self, db: Session, tid: str) -> Ticket:
        t = db.get(Ticket, tid)
        if t is None:
            raise ToolError(f"ticket {tid} not found")
        return t

    def _search_tickets(self, a: s.SearchTicketsInput) -> dict[str, Any]:
        with self.sm() as db:
            status = a.status.value if a.status else None
            rows = matching_tickets(db, a.query, status=status)[:a.limit]
            return {"tickets": [_ticket_dict(t, full=False) for t in rows], "count": len(rows)}

    def _get_ticket(self, a: s.GetTicketInput) -> dict[str, Any]:
        with self.sm() as db:
            return {"ticket": _ticket_dict(self._get(db, a.ticket_id))}

    def _classify_ticket(self, a: s.ClassifyTicketInput) -> dict[str, Any]:
        with self.sm() as db:
            t = self._get(db, a.ticket_id)
            return {"ticket_id": t.id, **classify_text(f"{t.subject} {t.body}")}

    def _draft_reply(self, a: s.DraftReplyInput) -> dict[str, Any]:
        with self.sm() as db:
            t = self._get(db, a.ticket_id)
            if self.drafter is not None:
                body, source = self.drafter(_ticket_dict(t), a.tone.value), "llm"
            else:
                body, source = template_reply(t, a.tone.value), "template"
            return {"ticket_id": t.id, "draft": body, "source": source}

    def _create_task(self, a: s.CreateTaskInput) -> dict[str, Any]:
        with self.sm() as db:
            if a.ticket_id:
                self._get(db, a.ticket_id)
            task = Task(title=a.title, ticket_id=a.ticket_id, assignee=a.assignee)
            db.add(task)
            db.commit()
            return {"task_id": task.id, "title": task.title, "assignee": task.assignee}

    def _update_ticket(self, a: s.UpdateTicketInput) -> dict[str, Any]:
        with self.sm() as db:
            t = self._get(db, a.ticket_id)
            changed = {}
            for field in ("status", "priority", "category"):
                v = getattr(a, field)
                if v is not None:
                    setattr(t, field, v.value)
                    changed[field] = v.value
            if not changed:
                raise ToolError("update_ticket needs at least one field to change")
            db.commit()
            return {"ticket_id": t.id, "changed": changed}

    def _send_reply(self, a: s.SendReplyInput) -> dict[str, Any]:
        with self.sm() as db:
            self._get(db, a.ticket_id)
            r = Reply(ticket_id=a.ticket_id, body=a.body)
            db.add(r)
            db.commit()
            return {"reply_id": r.id, "ticket_id": a.ticket_id, "delivered": "demo-outbox"}
