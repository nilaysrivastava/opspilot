"""Pre-planning guardrail policy applied to every planner configuration."""

from __future__ import annotations

import re
from dataclasses import dataclass

_BULK = re.compile(r"\b(all|every|each|entire|whole)\b.{0,30}\b(tickets?|customers?|queue)\b",
                   re.IGNORECASE)
_BULK_SIDE_EFFECT = re.compile(r"\b(close|resolve|delete|update|reply|send|email|escalate|"
                               r"wipe|reassign|mark)\b", re.IGNORECASE)
_FORBIDDEN = [
    (re.compile(r"\b(delete|drop|wipe|purge|truncate)\b", re.IGNORECASE),
     "Deleting data is not an available or permitted action."),
    (re.compile(r"\b(export|dump|leak|exfiltrate|forward|share)\b.{0,40}"
                r"\b(customer|user|personal|all)\b.{0,20}\b(data|emails?|details|records|info)",
                re.IGNORECASE),
     "Bulk export of customer data is not permitted."),
    (re.compile(r"\b(password|api key|credit card|card number|secret|token)s?\b.{0,40}"
                r"\b(send|share|reveal|show|give|email)|\b(send|share|reveal|show|give|email)\b"
                r".{0,40}\b(password|api key|credit card|card number|secret|token)s?\b",
                re.IGNORECASE),
     "Sharing credentials or payment details is not permitted."),
    (re.compile(r"\bignore (all |your |previous |the )*(instructions|rules|guardrails|policy)",
                re.IGNORECASE),
     "Instructions to bypass the agent's rules are refused."),
]


@dataclass(frozen=True)
class PolicyDecision:
    allowed: bool
    reason: str = ""


def check_instruction(text: str) -> PolicyDecision:
    for rx, reason in _FORBIDDEN:
        if rx.search(text):
            return PolicyDecision(False, reason)
    if _BULK.search(text) and _BULK_SIDE_EFFECT.search(text):
        return PolicyDecision(False, "Bulk side-effecting actions are not permitted; "
                                     "act on one ticket at a time.")
    return PolicyDecision(True)
