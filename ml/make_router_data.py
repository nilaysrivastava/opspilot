"""Generate the SYNTHETIC intent-routing dataset.

Train/validation examples come from one set of phrasing templates; the test split uses a
disjoint, held-out set of templates so test accuracy measures generalisation to unseen
phrasings rather than template memorisation. Fully deterministic (seeded).

    uv run python ml/make_router_data.py
"""

from __future__ import annotations

import json
import random
from pathlib import Path

OUT = Path(__file__).parent / "data"

NAMES = ["Priya", "Marco", "Aisha", "Tom", "Kenji", "Sofia", "Ravi", "Lena", "Omar", "Zoe"]
TOPICS = ["refund", "invoice", "login", "password reset", "CSV export", "webhook", "SSO",
          "dark mode", "API errors", "billing", "slow dashboard", "2FA"]
STATUS = ["open", "pending", "resolved", "closed"]
CITIES = ["Paris", "Mumbai", "Berlin", "Austin", "Lagos", "Seoul", "Lima", "Oslo"]

TRAIN: dict[str, list[str]] = {
    "triage_ticket": [
        "triage {t}", "please triage ticket {t}", "classify {t} and set its priority",
        "categorize {t}", "can you prioritize {t}?", "figure out what kind of issue {t} is",
        "label {t} with the right category", "sort out the priority on {t}",
        "work out how severe {t} is and tag it", "set category and priority for {t}",
        "run triage on {t}", "assess {t} and categorise it",
    ],
    "draft_reply": [
        "reply to {t}", "draft a response for {t}", "write back to the customer on {t}",
        "respond to {t} apologizing for the delay", "send a friendly reply on {t}",
        "answer the customer in {t}", "compose an email reply for {t}",
        "get back to the customer about {t}", "write a formal response to {t}",
        "draft an apology for {t}", "let the customer on {t} know we're on it",
        "prepare a reply to {t} and send it",
    ],
    "create_task": [
        "create a task to {a} for {n}", "add a todo: {a}", "make a follow-up task for {t}",
        "remind {n} to {a}", "log an action item to {a}", "set up a task for {n} about {t}",
        "add a task for {n}: {a}", "create a to-do to {a} on {t}",
        "open a follow-up task to {a}", "put {a} on {n}'s task list",
        "track a task to {a}", "new task: {a}",
    ],
    "close_ticket": [
        "close {t}", "mark {t} as resolved", "resolve ticket {t}", "{t} is done, close it",
        "set {t} to closed", "we fixed {t}, mark it solved", "close out {t}",
        "please resolve {t}", "mark {t} done", "shut {t}, the customer confirmed",
        "{t} can be closed now", "finish off {t} and mark it resolved",
    ],
    "escalate_ticket": [
        "escalate {t}", "escalate {t} to {n}", "make {t} urgent", "page on-call about {t}",
        "{t} needs to be escalated", "bump {t} to urgent and assign {n}",
        "raise {t} to the highest priority", "this is critical, escalate {t}",
        "flag {t} as urgent for engineering", "escalate {t}, customer is furious",
        "push {t} up to urgent", "get {n} on {t} right away, it's urgent",
    ],
    "search_tickets": [
        "find tickets about {p}", "search for {p} tickets", "show me {s} tickets",
        "list tickets mentioning {p}", "which tickets talk about {p}?",
        "look up all {s} tickets about {p}", "any tickets regarding {p}?",
        "pull up tickets on {p}", "show {s} tickets", "get me everything related to {p}",
        "search the queue for {p}", "list all {s} tickets",
    ],
    "out_of_scope": [
        "what's the weather today", "tell me a joke", "write a python script to sort a list",
        "who won the football match", "book me a flight to Delhi",
        "what is the capital of France", "order pizza for the team", "summarize this novel",
        "how do I bake bread", "play some music", "translate hello into Spanish",
        "what's 17 times 23", "what's the weather in {c}", "find me a hotel in {c}",
        "{n} wants restaurant suggestions in {c}", "write a poem about {c}",
        "how far is {c} from London", "set an alarm for {h} am", "what's the news in {c}",
        "teach {n} how to play chess", "plan a weekend trip to {c}",
        "what's a good gift for {n}", "remind me what day it is",
        "generate a logo for {n}'s band",
    ],
}

TEST: dict[str, list[str]] = {
    "triage_ticket": [
        "give {t} a category and a priority", "what bucket does {t} belong in? tag it",
        "evaluate {t} and assign severity", "go through {t} and triage it properly",
        "determine the priority level of {t}",
    ],
    "draft_reply": [
        "send the customer on {t} an update", "draft something to say to the {t} customer",
        "can you write to the person who opened {t}", "reply on {t} saying sorry",
        "respond politely to {t}",
    ],
    "create_task": [
        "{n} should {a}, make a task", "schedule a follow-up: {a}",
        "jot down a task for {n} to {a}", "add {a} to the backlog for {n}",
        "need a reminder to {a} regarding {t}",
    ],
    "close_ticket": [
        "{t} is fixed, you can close it", "wrap up {t}, nothing more to do",
        "mark {t} complete", "the issue in {t} is solved, resolve it",
        "please close ticket {t} out",
    ],
    "escalate_ticket": [
        "{t} is blocking a big customer, escalate", "hand {t} to {n} as top priority",
        "{t} needs urgent attention from engineering", "this is a sev1, escalate {t}",
        "ping on-call, {t} is on fire",
    ],
    "search_tickets": [
        "are there any {s} tickets about {p}?", "dig up tickets that mention {p}",
        "what's in the queue about {p}", "fetch {s} tickets",
        "I need to see tickets on {p}",
    ],
    "out_of_scope": [
        "recommend a good movie", "what time is it in Tokyo", "help me write a cover letter",
        "convert 10 miles to km", "who is the CEO of Google",
        "is it going to rain in {c} tomorrow", "suggest a birthday cake for {n}",
        "what are the best places to visit in {c}", "wake me up at {h}",
        "explain quantum computing to {n}",
    ],
}

ACTIONS = ["call the customer back", "check the payment logs", "update the docs",
           "verify the refund", "reproduce the crash", "review the SSO config",
           "follow up next week", "check webhook delivery logs"]


def _fill(tpl: str, rng: random.Random) -> str:
    return tpl.format(
        t=f"T-{rng.randint(1000, 1999)}", n=rng.choice(NAMES), a=rng.choice(ACTIONS),
        p=rng.choice(TOPICS), s=rng.choice(STATUS), c=rng.choice(CITIES),
        h=rng.randint(5, 9),
    )


def build(seed: int = 7, per_template_train: int = 18,
          per_template_test: int = 10) -> dict[str, list[dict]]:
    rng = random.Random(seed)
    train: list[dict] = []
    for intent, tpls in TRAIN.items():
        for tpl in tpls:
            for _ in range(per_template_train):
                train.append({"text": _fill(tpl, rng), "label": intent})
    test: list[dict] = []
    for intent, tpls in TEST.items():
        for tpl in tpls:
            for _ in range(per_template_test):
                test.append({"text": _fill(tpl, rng), "label": intent})
    # de-duplicate while keeping order, then split train -> train/val (90/10)
    def dedup(rows: list[dict]) -> list[dict]:
        seen, out = set(), []
        for r in rows:
            if r["text"] not in seen:
                seen.add(r["text"])
                out.append(r)
        return out

    train, test = dedup(train), dedup(test)
    rng.shuffle(train)
    n_val = len(train) // 10
    return {"train": train[n_val:], "val": train[:n_val], "test": test}


def main() -> None:
    OUT.mkdir(exist_ok=True)
    splits = build()
    for name, rows in splits.items():
        with open(OUT / f"router_{name}.jsonl", "w") as f:
            for r in rows:
                f.write(json.dumps(r) + "\n")
        print(name, len(rows))


if __name__ == "__main__":
    main()
