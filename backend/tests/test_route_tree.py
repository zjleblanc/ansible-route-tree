from __future__ import annotations

import json
from pathlib import Path

import jsonschema
import pytest

from ansible_route_tree.discovery.playbooks import discover_playbooks
from ansible_route_tree.ansible.graph_builder import build_route_graph
from ansible_route_tree.simulate import simulate_graph
from ansible_route_tree.schemas import (
    GROUP_ID_KEY,
    GROUP_KIND_KEY,
    INCLUDE_DEPTH_KEY,
    PARENT_INCLUDE_ID_KEY,
    PLAY_ID_KEY,
    SCOPE_DEPTH_KEY,
    EdgeKind,
    NodeKind,
    RouteGraph,
    SimulateRequest,
)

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


def _scope(n) -> tuple[int, str | None, str | None]:
    return (
        n.metadata.get(SCOPE_DEPTH_KEY),
        n.metadata.get(GROUP_ID_KEY),
        n.metadata.get(GROUP_KIND_KEY),
    )


def test_graph_multi_play_two_plays():
    root = REPOS / "multi_play"
    g, _ = build_route_graph(root, "site.yml")
    plays = [n for n in g.nodes if n.kind == NodeKind.Play]
    assert len(plays) == 2
    play_ids = {p.id for p in plays}
    assert not any(e.source in play_ids and e.target in play_ids for e in g.edges)
    _validate(g)


def test_scope_metadata_simple_play():
    root = REPOS / "simple"
    g, _ = build_route_graph(root, "site.yml")
    pb = next(n for n in g.nodes if n.kind == NodeKind.Playbook)
    play = next(n for n in g.nodes if n.kind == NodeKind.Play)
    task = next(n for n in g.nodes if n.kind == NodeKind.Task and n.label == "Always runs")
    assert _scope(pb) == (0, None, None)
    assert _scope(play) == (1, play.id, NodeKind.Play.value)
    assert _scope(task) == (1, play.id, NodeKind.Play.value)
    assert task.metadata.get(PLAY_ID_KEY) == play.id
    _validate(g)


def test_scope_metadata_include_tasks():
    root = REPOS / "with_includes"
    g, _ = build_route_graph(root, "playbooks/aws/add_disk_space.yml")
    play = next(n for n in g.nodes if n.kind == NodeKind.Play)
    inc = next(n for n in g.nodes if n.kind == NodeKind.Include)
    nested = next(n for n in g.nodes if n.label == "Resize volume")
    assert _scope(inc) == (2, inc.id, NodeKind.Include.value)
    assert nested.metadata[GROUP_ID_KEY] == inc.id
    assert nested.metadata[SCOPE_DEPTH_KEY] == 2
    assert nested.metadata[PLAY_ID_KEY] == play.id
    assert play.metadata[SCOPE_DEPTH_KEY] == 1
    _validate(g)


def test_scope_metadata_block_rescue_always():
    root = REPOS / "with_block"
    g, _ = build_route_graph(root, "site.yml")
    play = next(n for n in g.nodes if n.kind == NodeKind.Play)
    block = next(n for n in g.nodes if n.kind == NodeKind.Block)
    block_task = next(n for n in g.nodes if n.label == "Block task")
    rescue = next(n for n in g.nodes if n.kind == NodeKind.Rescue)
    rescue_task = next(n for n in g.nodes if n.label == "Rescue task")
    always_task = next(n for n in g.nodes if n.label == "Always task")
    before = next(n for n in g.nodes if n.label == "Before block")
    assert _scope(before) == (1, play.id, NodeKind.Play.value)
    assert _scope(block) == (2, block.id, NodeKind.Block.value)
    assert block_task.metadata[GROUP_ID_KEY] == block.id
    assert rescue.metadata[GROUP_ID_KEY] == block.id
    assert rescue_task.metadata[GROUP_ID_KEY] == block.id
    assert always_task.metadata[GROUP_ID_KEY] == block.id
    _validate(g)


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
    includes = [n for n in g.nodes if n.kind == NodeKind.Include]
    outer = next(n for n in includes if "nested_include.yml" in n.label)
    inner = next(n for n in includes if "nested_leaf.yml" in n.label)
    assert outer.metadata[INCLUDE_DEPTH_KEY] == 0
    assert outer.metadata[PARENT_INCLUDE_ID_KEY] is None
    assert inner.metadata[INCLUDE_DEPTH_KEY] == 1
    assert inner.metadata[PARENT_INCLUDE_ID_KEY] == outer.id
    nested_leaf = next(n for n in g.nodes if n.label == "Nested leaf task")
    assert nested_leaf.metadata[PARENT_INCLUDE_ID_KEY] == outer.id
    assert nested_leaf.metadata[GROUP_ID_KEY] == inner.id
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
