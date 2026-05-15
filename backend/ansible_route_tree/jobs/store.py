from __future__ import annotations

import json
import logging
import shutil
import time
from dataclasses import dataclass, field
from pathlib import Path
from threading import Lock
from uuid import uuid4

from ansible_route_tree.config import get_settings, workspace_root_resolved
from ansible_route_tree.discovery.playbooks import discover_playbooks

logger = logging.getLogger(__name__)

SESSION_META = ".session_meta.json"


@dataclass
class SessionRecord:
    id: str
    repo_path: Path
    created_epoch: float
    playbooks: list[tuple[str, str]] = field(default_factory=list)


class SessionStore:
    def __init__(self) -> None:
        self._lock = Lock()
        self._sessions: dict[str, SessionRecord] = {}

    def create(self, repo_path: Path, playbooks: list[tuple[str, str]], session_id: str | None = None) -> SessionRecord:
        sid = session_id or str(uuid4())
        rec = SessionRecord(id=sid, repo_path=repo_path.resolve(), created_epoch=time.time(), playbooks=playbooks)
        with self._lock:
            self._purge_unlocked()
            self._sessions[sid] = rec
        self._write_session_meta(rec)
        return rec

    def get(self, session_id: str) -> SessionRecord | None:
        with self._lock:
            self._purge_unlocked()
            rec = self._sessions.get(session_id)
            if rec is not None:
                return rec
            return self._restore_from_disk_unlocked(session_id)

    def _write_session_meta(self, rec: SessionRecord) -> None:
        """Persist session so it survives API process restarts (e.g. uvicorn --reload)."""
        session_dir = rec.repo_path.parent
        try:
            session_dir.mkdir(parents=True, exist_ok=True)
            payload = {
                "session_id": rec.id,
                "created_epoch": rec.created_epoch,
                "playbooks": [[p, n] for p, n in rec.playbooks],
            }
            (session_dir / SESSION_META).write_text(json.dumps(payload), encoding="utf-8")
        except OSError as e:
            logger.warning("could not write session meta for %s: %s", rec.id, e)

    def _restore_from_disk_unlocked(self, session_id: str) -> SessionRecord | None:
        root = workspace_root_resolved()
        session_dir = (root / session_id).resolve()
        repo_path = session_dir / "repo"
        if not repo_path.is_dir():
            return None

        meta_path = session_dir / SESSION_META
        created_epoch: float
        playbooks: list[tuple[str, str]]
        if meta_path.is_file():
            try:
                raw = json.loads(meta_path.read_text(encoding="utf-8"))
                created_epoch = float(raw.get("created_epoch", 0.0)) or time.time()
                raw_pbs = raw.get("playbooks")
                if isinstance(raw_pbs, list) and raw_pbs:
                    playbooks = [(str(a[0]), str(a[1])) for a in raw_pbs if isinstance(a, (list, tuple)) and len(a) >= 2]
                else:
                    playbooks = []
                if not playbooks:
                    playbooks = discover_playbooks(repo_path)
            except (OSError, ValueError, TypeError, IndexError) as e:
                logger.warning("invalid session meta for %s: %s", session_id, e)
                playbooks = discover_playbooks(repo_path)
                created_epoch = time.time()
        else:
            playbooks = discover_playbooks(repo_path)
            created_epoch = time.time()

        ttl = get_settings().session_ttl_seconds
        if time.time() - created_epoch > ttl:
            return None

        rec = SessionRecord(id=session_id, repo_path=repo_path.resolve(), created_epoch=created_epoch, playbooks=playbooks)
        self._sessions[session_id] = rec
        return rec

    def _purge_unlocked(self) -> None:
        ttl = get_settings().session_ttl_seconds
        now = time.time()
        to_remove: list[tuple[str, SessionRecord]] = []
        for k, v in self._sessions.items():
            if now - v.created_epoch > ttl:
                to_remove.append((k, v))
        for k, v in to_remove:
            self._sessions.pop(k, None)
            session_dir = v.repo_path.parent
            if session_dir.exists():
                shutil.rmtree(session_dir, ignore_errors=True)


sessions = SessionStore()
