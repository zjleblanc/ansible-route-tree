from __future__ import annotations

from pathlib import Path
from typing import Any

from ruamel.yaml import YAML

_yaml = YAML(typ="safe")


def _load(path: Path) -> Any:
    if not path.is_file():
        return None
    return _yaml.load(path.read_text(encoding="utf-8", errors="replace"))


def parse_collections_requirements(repo_root: Path) -> list[dict[str, Any]]:
    specs: list[dict[str, Any]] = []
    for rel in (
        "collections/requirements.yml",
        "ansible_collections/requirements.yml",
    ):
        p = repo_root / rel
        data = _load(p)
        if not data or not isinstance(data, dict):
            continue
        cols = data.get("collections")
        if not isinstance(cols, list):
            continue
        for c in cols:
            if isinstance(c, str):
                specs.append({"name": c, "source": str(p)})
            elif isinstance(c, dict) and "name" in c:
                specs.append({**c, "source": str(p)})
    return specs


def parse_roles_requirements(repo_root: Path) -> list[dict[str, Any]]:
    specs: list[dict[str, Any]] = []
    for rel in ("roles/requirements.yml", "requirements.yml"):
        p = repo_root / rel
        if rel == "requirements.yml" and not (repo_root / "roles").is_dir():
            continue
        data = _load(p)
        if not data or not isinstance(data, dict):
            continue
        roles = data.get("roles")
        if not isinstance(roles, list):
            continue
        for r in roles:
            if isinstance(r, dict):
                specs.append({**r, "source": str(p)})
            elif isinstance(r, str):
                specs.append({"name": r, "source": str(p)})
    return specs


def collection_name_from_spec(spec: dict[str, Any]) -> str | None:
    n = spec.get("name")
    if not isinstance(n, str) or "." not in n:
        return None
    base = n.split(":", 1)[0].split(",", 1)[0].strip()
    return base if "." in base else None
