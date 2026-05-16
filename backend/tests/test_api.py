from __future__ import annotations

import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from ansible_route_tree.main import app

REPOS = Path(__file__).parent / "fixtures" / "repos"


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def test_health(client: TestClient) -> None:
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_analyze_and_graph(monkeypatch: pytest.MonkeyPatch, client: TestClient, tmp_path) -> None:
    def fake_clone(git_url: str, dest: Path, **kwargs) -> Path:
        shutil.copytree(REPOS / "simple", dest)
        return dest

    monkeypatch.setattr("ansible_route_tree.main.clone_repo", fake_clone)
    monkeypatch.setattr("ansible_route_tree.main.workspace_root_resolved", lambda: tmp_path)

    r = client.post("/sessions/analyze", json={"git_url": "https://example.com/x.git", "ref": "main"})
    assert r.status_code == 200, r.text
    sid = r.json()["session_id"]
    gr = client.get(f"/sessions/{sid}/graph", params={"playbook": "site.yml"})
    assert gr.status_code == 200, gr.text
    data = gr.json()
    assert any(n["kind"] == "Fork" for n in data["nodes"])
    play = next(n for n in data["nodes"] if n["kind"] == "Play")
    assert play["metadata"]["hosts"] == "localhost"
    task = next(n for n in data["nodes"] if n["kind"] == "Task" and n["label"] == "Always runs")
    assert task["metadata"]["module"] == "ansible.builtin.debug"

    sim = client.post(
        f"/sessions/{sid}/simulate",
        json={"playbook": "site.yml", "env": {}, "extra_vars": {"use_branch": True}},
    )
    assert sim.status_code == 200
    assert sim.json()["forks"]
