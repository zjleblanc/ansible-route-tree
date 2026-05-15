from __future__ import annotations

from pathlib import Path

from ansible_route_tree.ansible.graph_builder import build_route_graph
from ansible_route_tree.ansible.requirements import (
    collection_name_from_spec,
    parse_collections_requirements,
)
from ansible_route_tree.schemas import RouteGraph
from ansible_route_tree.services.galaxy_resolve import fetch_missing_collections


def build_full_route_graph(repo_root: Path, playbook_rel: str, session_dir: Path) -> RouteGraph:
    g1, w1 = build_route_graph(repo_root, playbook_rel)
    warnings: list[str] = list(g1.warnings) + list(w1)

    missing: list[tuple[str, str]] = []
    for c in g1.collections:
        if c.source == "missing":
            missing.append((c.namespace, c.name))

    for spec in parse_collections_requirements(repo_root):
        cn = collection_name_from_spec(spec)
        if cn and "." in cn:
            ns, name = cn.split(".", 1)
            missing.append((ns, name))

    dedup: list[tuple[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for t in missing:
        if t in seen:
            continue
        seen.add(t)
        dedup.append(t)

    gpaths = fetch_missing_collections(session_dir, dedup, warnings)
    g2, w2 = build_route_graph(repo_root, playbook_rel, galaxy_collection_paths=gpaths)
    g2.warnings.extend(warnings + w2)
    return g2
