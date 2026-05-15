from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from ruamel.yaml import YAML

yaml = YAML(typ="safe")

logger = logging.getLogger(__name__)


def _plays_from_document(data: Any) -> list[dict[str, Any]]:
    """Top-level structure Ansible uses for playbooks (same idea as graph_builder)."""
    if isinstance(data, list):
        return [p for p in data if isinstance(p, dict)]
    if isinstance(data, dict):
        return [data]
    return []


def _play_would_run_in_graph(play: dict[str, Any]) -> bool:
    """True if graph_builder would emit an import-playbook node or a normal play (has hosts)."""
    if "import_playbook" in play:
        return True
    return "hosts" in play


def _parsed_document_has_plays(data: Any) -> bool:
    plays = _plays_from_document(data)
    return bool(plays) and any(_play_would_run_in_graph(p) for p in plays)


def _skip_discovery_path(rel_posix: str) -> bool:
    """Skip paths that are almost never top-level Ansible playbooks."""
    parts = rel_posix.replace("\\", "/").split("/")
    if "group_vars" in parts or "host_vars" in parts:
        return True
    for i, part in enumerate(parts):
        if part != "roles" or i + 2 >= len(parts):
            continue
        role_section = parts[i + 2]
        if role_section in {"tasks", "handlers", "meta", "defaults", "vars", "files", "templates", "lookup"}:
            return True
    return False


def _is_playbook_file(path: Path, repo_root: Path) -> bool:
    if path.suffix.lower() not in (".yml", ".yaml"):
        return False
    try:
        rel = path.relative_to(repo_root).as_posix()
    except ValueError:
        return False
    if _skip_discovery_path(rel):
        return False
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return False
    try:
        data = yaml.load(text)
    except Exception:  # noqa: BLE001
        return False
    if data is None:
        return False
    return _parsed_document_has_plays(data)


def discover_playbooks(repo_root: Path) -> list[tuple[str, str]]:
    """Return list of (relative_posix_path, display_name)."""
    found: list[tuple[str, str]] = []
    skip_dirs = {".git", "galaxy_cache", ".venv", "node_modules", "__pycache__"}

    for p in sorted(repo_root.rglob("*.yml")):
        if any(part in skip_dirs for part in p.parts):
            continue
        if _is_playbook_file(p, repo_root):
            rel = p.relative_to(repo_root).as_posix()
            found.append((rel, rel))
    for p in sorted(repo_root.rglob("*.yaml")):
        if any(part in skip_dirs for part in p.parts):
            continue
        if _is_playbook_file(p, repo_root):
            rel = p.relative_to(repo_root).as_posix()
            if (rel, rel) not in found:
                found.append((rel, rel))
    return found
