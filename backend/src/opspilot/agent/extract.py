"""Deterministic slot extraction shared by the router-based planners."""

from __future__ import annotations

import re

_TICKET_RE = re.compile(r"(?<![\w-])(?:T-?\s?|ticket\s*#?\s*|#)(\d{3,6})\b", re.IGNORECASE)
_ASSIGNEE_RE = re.compile(
    r"\b(?i:assign(?:ed)?\s+(?:it\s+|this\s+|that\s+)?to|for|owner\s*:?|give\s+it\s+to|"
    r"have|get|remind|ask|escalate\s+\S+\s+to|escalate\s+it\s+to)\s+([A-Z][a-z]{2,})\b"
)
_NOT_NAMES = {"The", "This", "That", "Ticket", "Customer", "Support", "Billing", "Engineering",
              "Today", "Tomorrow", "Me", "Him", "Her", "Them", "Monday", "Friday"}
_STOP = set(
    "a an the to me my our all any some find show search list look up "
    "for about with tickets ticket that are is of in on please can you could which "
    "what get pull everything related regarding mentioning mention mentions anything "
    "status".split()
)
_STATUSES = ("open", "pending", "resolved", "closed")


def ticket_ids(text: str) -> list[str]:
    seen: list[str] = []
    for m in _TICKET_RE.finditer(text):
        tid = f"T-{m.group(1)}"
        if tid not in seen:
            seen.append(tid)
    return seen


def assignee(text: str) -> str | None:
    for m in _ASSIGNEE_RE.finditer(text):
        name = m.group(1)
        if name not in _NOT_NAMES:
            return name
    return None


def tone(text: str) -> str:
    t = text.lower()
    if any(w in t for w in ("apolog", "sorry", "make amends")):
        return "apologetic"
    if any(w in t for w in ("formal", "professional", "polite")):
        return "formal"
    return "friendly"


def status_filter(text: str) -> str | None:
    t = text.lower()
    for s in _STATUSES:
        if re.search(rf"\b{s}\b", t):
            return s
    return None


def close_status(text: str) -> str:
    t = text.lower()
    if any(w in t for w in ("resolv", "fixed", "solved")) or re.search(r"\bmark\b.*\bdone\b", t):
        return "resolved"
    return "closed"


def search_query(text: str) -> str:
    words = re.findall(r"[A-Za-z0-9']+", text.lower())
    kept = [w for w in words if w not in _STOP and w not in _STATUSES]
    return " ".join(kept)[:200]


def task_title(text: str) -> str:
    t = _TICKET_RE.sub("", text)
    t = re.sub(r"\b(?:assign(?:ed)?\s+(?:it\s+)?to|owner\s*:?)\s+[A-Z][a-z]+\b", "", t)
    t = re.sub(r"^\s*(?:please\s+)?(?:create|add|make|open|log|set up)\s+(?:a\s+|an\s+)?"
               r"(?:follow-?up\s+)?(?:task|todo|to-do|action item)\s*(?:to|for|:)?\s*",
               "", t, flags=re.IGNORECASE)
    t = re.sub(r"\s+", " ", t).strip(" .,:;-")
    title = (t[:1].upper() + t[1:]) if t else "Follow up"
    return title[:150] if len(title) >= 3 else "Follow up"
