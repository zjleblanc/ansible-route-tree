from __future__ import annotations

import json
from pathlib import Path

import jsonschema
import pytest

from ansible_route_tree.discovery.playbooks import discover_playbooks
from ansible_route_tree.ansible.graph_builder import build_route_graph
from ansible_route_tree.simulate import simulate_graph
from ansible_route_tree.schemas import EdgeKind, RouteGraph, SimulateRequest, NodeKind

FIXTURES = Path(__file__).parent / "fixtures"
REPOS = FIXTURES / "repos"


def _schema():
    return json.loads((FIXTURES / "graph_schema.json").read_text())


def _validate(graph: RouteGraph) -> None:
    jsonschema.validate(json.loads(graph.model_dump_json()), _schema())


def test_discover_simple():
    root = REPOS / "simple"
    pbs = discover_playbooks(root)
    paths = [p for p, _ in pbs]
    assert "site.yml" in paths


def test_discover_multi():
    root = REPOS / "multi"
    pbs = discover_playbooks(root)
    assert len(pbs) >= 2


def test_discover_excludes_collections_requirements():
    root = REPOS / "with_requirements"
    pbs = discover_playbooks(root)
    paths = [p for p, _ in pbs]
    assert "site.yml" in paths
    assert not any("collections/requirements" in p for p in paths)


def test_discover_excludes_role_internals():
    root = REPOS / "with_role"
    pbs = discover_playbooks(root)
    paths = [p for p, _ in pbs]
    assert "site.yml" in paths
    assert not any("roles/" in p and "/tasks/" in p for p in paths)


def test_graph_simple_fork():
    root = REPOS / "simple"
    g, w = build_route_graph(root, "site.yml")
    kinds = [n.kind for n in g.nodes]
    assert NodeKind.Playbook in kinds
    assert NodeKind.Fork in kinds
    assert not w or isinstance(w, list)
    play = next(n for n in g.nodes if n.kind == NodeKind.Play)
    assert play.metadata.get("hosts") == "localhost"
    task = next(n for n in g.nodes if n.kind == NodeKind.Task and n.label == "Always runs")
    assert task.metadata.get("module") == "ansible.builtin.debug"
    _validate(g)


def test_graph_with_role():
    root = REPOS / "with_role"
    g, _ = build_route_graph(root, "site.yml")
    kinds = [n.kind for n in g.nodes]
    assert NodeKind.Role in kinds
    _validate(g)


def test_simulate_fork_boolean():
    root = REPOS / "simple"
    g, _ = build_route_graph(root, "site.yml")
    req = SimulateRequest(playbook="site.yml", env={}, extra_vars={"use_branch": True})
    forks = simulate_graph(g, req)
    cond = [f for f in forks if f.when_expression and "use_branch" in f.when_expression]
    assert cond
    assert cond[0].result is True


def test_graph_include_tasks_fqcn_expands():
    root = REPOS / "with_includes"
    g, _ = build_route_graph(root, "playbooks/aws/add_disk_space.yml")
    task_labels = [n.label for n in g.nodes if n.kind == NodeKind.Task]
    assert "Get volume info" in task_labels
    assert "Resize volume" in task_labels
    assert "Capture df results" in task_labels
    assert "Resize volume on Windows" in task_labels
    includes = [n for n in g.nodes if n.kind == NodeKind.Include]
    assert any(n.data.get("tasks_file") == "playbooks/aws/tasks/resize_vol_rhel.yml" for n in includes)
    include_ids = {n.id for n in includes}
    assert any(
        e.kind == EdgeKind.next
        and e.source in include_ids
        and any(t.kind == NodeKind.Task for t in g.nodes if t.id == e.target)
        for e in g.edges
    )
    assert not any(
        n.kind == NodeKind.TasksFile and "resize_vol_rhel" in n.label for n in g.nodes
    )
    assert not any(n.kind == NodeKind.Unknown and "include_tasks" in n.label for n in g.nodes)
    _validate(g)


def test_graph_nested_import_and_include_chain():
    root = REPOS / "with_includes"
    g, _ = build_route_graph(root, "playbooks/aws/nested_chain.yml")
    task_labels = [n.label for n in g.nodes if n.kind == NodeKind.Task]
    assert "Outer include step" in task_labels
    assert "Nested leaf task" in task_labels
    _validate(g)


def test_graph_import_role_expands():
    root = REPOS / "with_includes"
    g, _ = build_route_graph(root, "playbooks/role_include.yml")
    task_labels = [n.label for n in g.nodes if n.kind == NodeKind.Task]
    assert "Demo role main task" in task_labels
    assert "Demo role extra task" in task_labels
    roles = [n for n in g.nodes if n.kind == NodeKind.Role]
    assert any("import_role" in n.label for n in roles)
    assert any("include_role" in n.label for n in roles)
    assert any(n.data.get("tasks_file") == "roles/demo_role/tasks/main.yml" for n in roles)
    assert any(n.data.get("tasks_file") == "roles/demo_role/tasks/extra.yml" for n in roles)
    role_ids = {n.id for n in roles}
    assert any(
        e.kind == EdgeKind.next
        and e.source in role_ids
        and any(t.kind == NodeKind.Task for t in g.nodes if t.id == e.target)
        for e in g.edges
    )
    _validate(g)


def test_graph_merge_nodes_marked_synthetic():
    root = REPOS / "with_includes"
    g, _ = build_route_graph(root, "playbooks/aws/add_disk_space.yml")
    merges = [n for n in g.nodes if n.label == "merge"]
    assert merges
    assert all(n.kind == NodeKind.Unknown and n.data.get("synthetic") for n in merges)


def test_build_full_route_graph_skips_galaxy(monkeypatch, tmp_path):
    monkeypatch.setattr(
        "ansible_route_tree.services.galaxy_resolve.fetch_missing_collections",
        lambda *a, **k: {},
    )
    from ansible_route_tree.services.analysis import build_full_route_graph

    g = build_full_route_graph(REPOS / "simple", "site.yml", tmp_path)
    _validate(g)
