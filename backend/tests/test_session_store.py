from __future__ import annotations

from pathlib import Path

import pytest

from ansible_route_tree.jobs.store import SESSION_META, SessionStore


@pytest.fixture
def isolated_store(monkeypatch, tmp_path: Path) -> SessionStore:
    monkeypatch.setattr("ansible_route_tree.jobs.store.workspace_root_resolved", lambda: tmp_path)
    return SessionStore()


def test_restore_session_after_memory_loss(isolated_store: SessionStore, tmp_path: Path) -> None:
    sid = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    session_dir = tmp_path / sid
    repo = session_dir / "repo"
    repo.mkdir(parents=True)
    (repo / "site.yml").write_text(
        "---\n- hosts: localhost\n  gather_facts: false\n  tasks: []\n",
        encoding="utf-8",
    )
    playbooks = [("site.yml", "site.yml")]
    rec = isolated_store.create(repo, playbooks, session_id=sid)
    assert (session_dir / SESSION_META).is_file()

    isolated_store._sessions.clear()  # noqa: SLF001 — simulate API process restart

    again = isolated_store.get(sid)
    assert again is not None
    assert again.id == rec.id
    assert again.repo_path == rec.repo_path
    assert again.playbooks == playbooks


def test_restore_without_meta_rediscovers_playbooks(isolated_store: SessionStore, tmp_path: Path) -> None:
    sid = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
    session_dir = tmp_path / sid
    repo = session_dir / "repo"
    repo.mkdir(parents=True)
    (repo / "site.yml").write_text(
        "---\n- hosts: localhost\n  gather_facts: false\n  tasks: []\n",
        encoding="utf-8",
    )
    isolated_store.create(repo, [("site.yml", "site.yml")], session_id=sid)
    meta = session_dir / SESSION_META
    assert meta.is_file()
    meta.unlink()
    isolated_store._sessions.clear()  # noqa: SLF001

    again = isolated_store.get(sid)
    assert again is not None
    assert ("site.yml", "site.yml") in again.playbooks


def test_restore_returns_none_when_repo_missing(isolated_store: SessionStore) -> None:
    sid = "cccccccc-cccc-cccc-cccc-cccccccccccc"
    assert isolated_store.get(sid) is None
