from __future__ import annotations

import logging
import shutil
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from ansible_route_tree.config import get_settings, workspace_root_resolved
from ansible_route_tree.discovery.playbooks import discover_playbooks
from ansible_route_tree.ingest.git_clone import clone_repo, dir_size_mb, redact_url
from ansible_route_tree.jobs.store import sessions
from ansible_route_tree.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    PlaybookInfo,
    RouteGraph,
    SimulateRequest,
    SimulateResponse,
)
from ansible_route_tree.services.analysis import build_full_route_graph
from ansible_route_tree.simulate import simulate_graph

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Ansible Route Tree", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/sessions/analyze", response_model=AnalyzeResponse)
def analyze(req: AnalyzeRequest) -> AnalyzeResponse:
    settings = get_settings()
    root = workspace_root_resolved()
    session_id = str(uuid4())
    session_dir = root / session_id
    repo_path = session_dir / "repo"
    try:
        clone_repo(
            req.git_url,
            repo_path,
            ref=req.ref,
            username=req.username,
            password=req.password,
            timeout_seconds=settings.clone_timeout_seconds,
        )
    except Exception as e:  # noqa: BLE001
        logger.exception("clone failed for %s", redact_url(req.git_url))
        if session_dir.exists():
            shutil.rmtree(session_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=f"Clone failed: {e}") from e

    size_mb = dir_size_mb(repo_path)
    if size_mb > settings.max_repo_mb:
        shutil.rmtree(session_dir, ignore_errors=True)
        raise HTTPException(
            status_code=400,
            detail=f"Repository too large ({size_mb:.1f} MB > {settings.max_repo_mb} MB)",
        )

    pbs = discover_playbooks(repo_path)
    sessions.create(repo_path, pbs, session_id=session_id)
    playbooks = [PlaybookInfo(path=p, name=n) for p, n in pbs]
    return AnalyzeResponse(session_id=session_id, playbooks=playbooks)


@app.get("/sessions/{session_id}/graph", response_model=RouteGraph)
def get_graph(session_id: str, playbook: str) -> RouteGraph:
    rec = sessions.get(session_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Session not found")
    if not any(p == playbook for p, _ in rec.playbooks):
        raise HTTPException(status_code=400, detail="Unknown playbook for this session")
    session_dir = rec.repo_path.parent
    return build_full_route_graph(rec.repo_path, playbook, session_dir)


@app.post("/sessions/{session_id}/simulate", response_model=SimulateResponse)
def post_simulate(session_id: str, req: SimulateRequest) -> SimulateResponse:
    rec = sessions.get(session_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Session not found")
    if not any(p == req.playbook for p, _ in rec.playbooks):
        raise HTTPException(status_code=400, detail="Unknown playbook for this session")
    session_dir = rec.repo_path.parent
    graph = build_full_route_graph(rec.repo_path, req.playbook, session_dir)
    forks = simulate_graph(graph, req)
    return SimulateResponse(forks=forks)
