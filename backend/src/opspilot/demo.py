"""Short-lived, independently seeded workspaces for the single-worker demo."""

from __future__ import annotations

import asyncio
import secrets
import time
from dataclasses import dataclass, field
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import HTTPException
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from .db import make_sessionmaker
from .seed import seed

SESSION_COOKIE = "opspilot_demo"
SESSION_TTL = 2 * 60 * 60


@dataclass
class Workspace:
    path: Path
    db: sessionmaker[Session]
    last_used: float
    active: int = 0
    writes: asyncio.Lock = field(default_factory=asyncio.Lock)

    @property
    def url(self) -> str:
        return f"sqlite:///{self.path}"

    def close(self) -> None:
        engine = self.db.kw["bind"]
        if isinstance(engine, Engine):
            engine.dispose()
        self.path.unlink(missing_ok=True)


class DemoWorkspaces:
    def __init__(self, *, ttl: int = SESSION_TTL, capacity: int = 128) -> None:
        self.directory = TemporaryDirectory(prefix="opspilot-demo-")
        self.entries: dict[str, Workspace] = {}
        self.ttl = ttl
        self.capacity = capacity

    def get(self, token: str | None) -> Workspace | None:
        now = time.monotonic()
        for key, entry in list(self.entries.items()):
            if not entry.active and now - entry.last_used >= self.ttl:
                entry.close()
                del self.entries[key]
        workspace = self.entries.get(token) if token else None
        if workspace is not None:
            workspace.last_used = now
        return workspace

    def create(self) -> str:
        if len(self.entries) >= self.capacity:
            raise HTTPException(503, "The demo is full. Please try again later.")
        token = secrets.token_urlsafe(32)
        path = Path(self.directory.name) / f"{token}.sqlite3"
        db = make_sessionmaker(f"sqlite:///{path}")
        workspace = Workspace(path, db, time.monotonic())
        try:
            seed(db)
        except Exception:
            workspace.close()
            raise
        self.entries[token] = workspace
        return token

    def close(self) -> None:
        for workspace in self.entries.values():
            workspace.close()
        self.directory.cleanup()
