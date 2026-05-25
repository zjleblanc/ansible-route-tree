from __future__ import annotations

import re
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Callable, Iterator

from ansible_route_tree.ansible.fqcn import (
    collect_fqcn_strings_from_value,
    fqcn_from_module_key,
    scan_task_fqcns,
    task_module_key,
)
from ansible_route_tree.ansible.parse import load_yaml
from ansible_route_tree.schemas import (
    GROUP_ID_KEY,
    GROUP_KIND_KEY,
    INCLUDE_DEPTH_KEY,
    PARENT_INCLUDE_ID_KEY,
    PLAY_ID_KEY,
    SCOPE_DEPTH_KEY,
    CollectionResolution,
    EdgeKind,
    GraphEdge,
    GraphNode,
    NodeKind,
    RouteGraph,
)


def _play_collections(play: dict[str, Any]) -> list[str]:
    c = play.get("collections")
    if isinstance(c, list):
        return [str(x) for x in c if isinstance(x, str)]
    return []


def _task_name(task: dict[str, Any], module_key: str | None) -> str:
    n = task.get("name")
    if isinstance(n, str) and n.strip():
        return n.strip()
    if module_key:
        return module_key
    return "task"


def _literal_import_path(val: Any) -> str | None:
    if isinstance(val, str) and "{{" not in val and "{%" not in val:
        return val
    return None


_TASK_FILE_DIRECTIVES = frozenset({"include_tasks", "import_tasks"})
_ROLE_DIRECTIVES = frozenset({"import_role", "include_role"})


def _when_str(item: dict[str, Any]) -> str | None:
    when_raw = item.get("when")
    if when_raw is None:
        return None
    if isinstance(when_raw, bool):
        return "true" if when_raw else "false"
    return str(when_raw)


def _task_file_directive(item: dict[str, Any]) -> tuple[str, Any] | None:
    for key in _TASK_FILE_DIRECTIVES:
        if key in item:
            return key, item[key]
    for key, val in item.items():
        if key == "name":
            continue
        bare = key.rsplit(".", 1)[-1]
        if bare in _TASK_FILE_DIRECTIVES:
            return bare, val
    return None


def _normalize_role_args(val: Any) -> dict[str, Any]:
    if isinstance(val, str):
        return {"name": val}
    if isinstance(val, dict):
        return val
    return {}


def _role_directive(item: dict[str, Any]) -> tuple[str, dict[str, Any]] | None:
    for key in _ROLE_DIRECTIVES:
        if key in item:
            return key, _normalize_role_args(item[key])
    for key, val in item.items():
        if key == "name":
            continue
        bare = key.rsplit(".", 1)[-1]
        if bare in _ROLE_DIRECTIVES:
            return bare, _normalize_role_args(val)
    return None


def _role_task_filenames(tasks_from: str | None) -> list[str]:
    if not tasks_from:
        return ["main.yml"]
    if tasks_from.endswith((".yml", ".yaml")):
        return [tasks_from]
    return [tasks_from, f"{tasks_from}.yml", f"{tasks_from}.yaml"]


def _role_tasks_path_candidates(role_name: str, tasks_from: str | None) -> list[str]:
    paths: list[str] = []
    parts = role_name.split(".")
    if len(parts) == 3:
        ns, coll, rname = parts[0], parts[1], parts[2]
        for fname in _role_task_filenames(tasks_from):
            paths.append(f"collections/ansible_collections/{ns}/{coll}/roles/{rname}/tasks/{fname}")
    for fname in _role_task_filenames(tasks_from):
        paths.append(f"roles/{role_name}/tasks/{fname}")
    return paths


def _play_metadata(play: dict[str, Any]) -> dict[str, Any]:
    hosts = play.get("hosts")
    if hosts is None:
        return {}
    return {"hosts": hosts}


def _task_metadata(module_key: str | None, fqcn: str | None) -> dict[str, Any]:
    module = fqcn or module_key
    if not module:
        return {}
    return {"module": module}


class _GraphBuilder:
    def __init__(
        self,
        repo_root: Path,
        playbook_path: str,
        extra_roots: list[Path],
        galaxy_collection_paths: dict[str, Path],
        on_warning: Callable[[str], None],
    ) -> None:
        self.repo_root = repo_root
        self.playbook_path = playbook_path
        self.extra_roots = extra_roots
        self.galaxy_collection_paths = galaxy_collection_paths
        self.on_warning = on_warning
        self.nodes: list[GraphNode] = []
        self.edges: list[GraphEdge] = []
        self._seq = 0
        self.fqcn_seen: set[str] = set()
        self._scope_stack: list[tuple[str, NodeKind]] = []

    def _attach_scope(self, node: GraphNode) -> None:
        node.metadata[SCOPE_DEPTH_KEY] = len(self._scope_stack)
        play_id: str | None = None
        for gid, gkind in self._scope_stack:
            if gkind == NodeKind.Play:
                play_id = gid
        if self._scope_stack:
            gid, gkind = self._scope_stack[-1]
            node.metadata[GROUP_ID_KEY] = gid
            node.metadata[GROUP_KIND_KEY] = gkind.value
        else:
            node.metadata[GROUP_ID_KEY] = None
            node.metadata[GROUP_KIND_KEY] = None
        node.metadata[PLAY_ID_KEY] = play_id
        include_stack = [gid for gid, gkind in self._scope_stack if gkind == NodeKind.Include]
        if include_stack:
            node.metadata[INCLUDE_DEPTH_KEY] = len(include_stack) - 1
            node.metadata[PARENT_INCLUDE_ID_KEY] = (
                include_stack[-2] if len(include_stack) > 1 else None
            )
        else:
            node.metadata[INCLUDE_DEPTH_KEY] = None
            node.metadata[PARENT_INCLUDE_ID_KEY] = None

    def _append_node(self, node: GraphNode) -> GraphNode:
        self._attach_scope(node)
        self.nodes.append(node)
        return node

    @contextmanager
    def _scope(self, anchor: GraphNode) -> Iterator[None]:
        self._scope_stack.append((anchor.id, anchor.kind))
        try:
            yield
        finally:
            self._scope_stack.pop()

    def _nid(self, prefix: str) -> str:
        self._seq += 1
        return f"{prefix}_{self._seq}"

    def _eid(self) -> str:
        self._seq += 1
        return f"e_{self._seq}"

    def _resolve_repo_path(self, rel: str) -> Path | None:
        for root in [self.repo_root, *self.extra_roots]:
            p = (root / rel).resolve()
            try:
                p.relative_to(root.resolve())
            except ValueError:
                continue
            if p.is_file():
                return p
        return None

    def _resolve_task_file_path(self, rel: str, source_file: str) -> Path | None:
        parent = Path(source_file).parent
        if parent.parts:
            from_source = (parent / rel).as_posix()
            found = self._resolve_repo_path(from_source)
            if found:
                return found
        return self._resolve_repo_path(rel)

    def _resolve_role_tasks_file(self, role_name: str, tasks_from: str | None) -> Path | None:
        for rel in _role_tasks_path_candidates(role_name, tasks_from):
            found = self._resolve_repo_path(rel)
            if found:
                return found
        return None

    def _rel_from_any_root(self, p: Path) -> str:
        for root in [self.repo_root, *self.extra_roots]:
            try:
                return p.resolve().relative_to(root.resolve()).as_posix()
            except ValueError:
                continue
        return p.as_posix()

    def build(self) -> RouteGraph:
        pb_file = self.repo_root / self.playbook_path
        if not pb_file.is_file():
            for root in self.extra_roots:
                alt = root / self.playbook_path
                if alt.is_file():
                    pb_file = alt
                    break
        if not pb_file.is_file():
            self.on_warning(f"Playbook not found: {self.playbook_path}")
            return RouteGraph(
                playbook_path=self.playbook_path,
                nodes=[],
                edges=[],
                warnings=[f"Playbook not found: {self.playbook_path}"],
            )

        data = load_yaml(pb_file)
        plays: list[dict[str, Any]] = []
        if isinstance(data, list):
            plays = [p for p in data if isinstance(p, dict)]
        elif isinstance(data, dict):
            plays = [data]

        pb_node = GraphNode(
            id=self._nid("playbook"),
            kind=NodeKind.Playbook,
            label=Path(self.playbook_path).name,
            data={"path": self.playbook_path},
        )
        self._append_node(pb_node)
        last_id = pb_node.id

        for pi, play in enumerate(plays):
            if "import_playbook" in play:
                ip = play["import_playbook"]
                path = _literal_import_path(ip)
                n = GraphNode(
                    id=self._nid("import_pb"),
                    kind=NodeKind.ImportPlaybook,
                    label=f"import_playbook: {path or ip}",
                    data={"import_playbook": ip, "path": path},
                )
                self._append_node(n)
                self.edges.append(GraphEdge(id=self._eid(), source=last_id, target=n.id, kind=EdgeKind.next))
                if not path:
                    self.on_warning("import_playbook uses templated path; not expanded")
                last_id = n.id
                continue
            if "hosts" not in play:
                continue
            play_label = str(play.get("name") or f"play {pi}")
            play_node = GraphNode(
                id=self._nid("play"),
                kind=NodeKind.Play,
                label=play_label,
                data={
                    "hosts": play.get("hosts"),
                    "name": play.get("name"),
                    "file": self.playbook_path,
                },
                metadata=_play_metadata(play),
            )
            self.edges.append(GraphEdge(id=self._eid(), source=last_id, target=play_node.id, kind=EdgeKind.next))
            pc = _play_collections(play)
            inner_last = play_node.id
            with self._scope(play_node):
                self._append_node(play_node)
                for section in ("pre_tasks", "roles", "tasks", "post_tasks"):
                    if section == "roles" and section in play:
                        inner_last = self._walk_roles(play["roles"], inner_last, pc, self.playbook_path)
                    elif section in play and isinstance(play[section], list):
                        inner_last = self._walk_tasks(play[section], inner_last, pc, self.playbook_path)
            last_id = inner_last

        cols = self._collection_manifest()
        return RouteGraph(
            playbook_path=self.playbook_path,
            nodes=self.nodes,
            edges=self.edges,
            warnings=[],
            collections=cols,
        )

    def _walk_roles(self, roles: Any, prev_id: str, play_collections: list[str], source_file: str) -> str:
        if not isinstance(roles, list):
            return prev_id
        cur = prev_id
        for spec in roles:
            if isinstance(spec, str):
                role_args: dict[str, Any] = {"name": spec}
            elif isinstance(spec, dict) and "role" in spec:
                role_args = {"name": str(spec["role"])}
                tf = spec.get("tasks_from")
                if isinstance(tf, str) and _literal_import_path(tf):
                    role_args["tasks_from"] = _literal_import_path(tf)
            else:
                self.on_warning(f"Unsupported role spec: {spec!r}")
                continue
            cur = self._expand_role(cur, "role", role_args, play_collections, source_file)
        return cur

    def _walk_tasks(
        self,
        tasks: list[Any],
        prev_id: str,
        play_collections: list[str],
        source_file: str,
    ) -> str:
        cur = prev_id
        for item in tasks:
            if not isinstance(item, dict):
                continue
            if "block" in item:
                cur = self._walk_block(item, cur, play_collections, source_file)
                continue
            directive = _task_file_directive(item)
            if directive is not None:
                dname, path_raw = directive
                when_str = _when_str(item)
                if when_str is not None:
                    fork = GraphNode(
                        id=self._nid("fork"),
                        kind=NodeKind.Fork,
                        label=f"when: {when_str[:80]}",
                        data={"when": when_str, "file": source_file},
                    )
                    self._append_node(fork)
                    self.edges.append(GraphEdge(id=self._eid(), source=cur, target=fork.id, kind=EdgeKind.next))
                    merge_after = self._nid("merge")
                    merge_node = GraphNode(
                        id=merge_after,
                        kind=NodeKind.Unknown,
                        label="merge",
                        data={"synthetic": True},
                    )
                    self._append_node(merge_node)
                    end = self._expand_task_file(
                        fork.id,
                        dname,
                        path_raw,
                        play_collections,
                        source_file,
                        first_edge_kind=EdgeKind.on_true,
                        first_edge_label="run",
                    )
                    self.edges.append(
                        GraphEdge(id=self._eid(), source=end, target=merge_node.id, kind=EdgeKind.next)
                    )
                    self.edges.append(
                        GraphEdge(
                            id=self._eid(),
                            source=fork.id,
                            target=merge_node.id,
                            kind=EdgeKind.on_false,
                            label="skip",
                        )
                    )
                    cur = merge_node.id
                else:
                    cur = self._expand_task_file(cur, dname, path_raw, play_collections, source_file)
                continue
            role_directive = _role_directive(item)
            if role_directive is not None:
                dname, role_args = role_directive
                when_str = _when_str(item)
                if when_str is not None:
                    fork = GraphNode(
                        id=self._nid("fork"),
                        kind=NodeKind.Fork,
                        label=f"when: {when_str[:80]}",
                        data={"when": when_str, "file": source_file},
                    )
                    self._append_node(fork)
                    self.edges.append(GraphEdge(id=self._eid(), source=cur, target=fork.id, kind=EdgeKind.next))
                    merge_after = self._nid("merge")
                    merge_node = GraphNode(
                        id=merge_after,
                        kind=NodeKind.Unknown,
                        label="merge",
                        data={"synthetic": True},
                    )
                    self._append_node(merge_node)
                    end = self._expand_role(
                        fork.id,
                        dname,
                        role_args,
                        play_collections,
                        source_file,
                        first_edge_kind=EdgeKind.on_true,
                        first_edge_label="run",
                    )
                    self.edges.append(
                        GraphEdge(id=self._eid(), source=end, target=merge_node.id, kind=EdgeKind.next)
                    )
                    self.edges.append(
                        GraphEdge(
                            id=self._eid(),
                            source=fork.id,
                            target=merge_node.id,
                            kind=EdgeKind.on_false,
                            label="skip",
                        )
                    )
                    cur = merge_node.id
                else:
                    cur = self._expand_role(cur, dname, role_args, play_collections, source_file)
                continue
            if "role" in item or ("roles" not in item and self._looks_like_role_task(item)):
                name = str(item.get("role", ""))
                if not name:
                    continue
                role_args: dict[str, Any] = {"name": name}
                tasks_from_raw = item.get("tasks_from")
                if isinstance(tasks_from_raw, str):
                    lit = _literal_import_path(tasks_from_raw)
                    if lit:
                        role_args["tasks_from"] = lit
                cur = self._expand_role(cur, "role", role_args, play_collections, source_file)
                continue

            scan_task_fqcns(item, play_collections, self.fqcn_seen)
            collect_fqcn_strings_from_value(item, self.fqcn_seen)

            mk = task_module_key(item)
            fq = fqcn_from_module_key(mk, item, play_collections)
            label = _task_name(item, mk)
            when_str = _when_str(item)

            merge_after = self._nid("merge")

            if when_str is not None:
                fork = GraphNode(
                    id=self._nid("fork"),
                    kind=NodeKind.Fork,
                    label=f"when: {when_str[:80]}",
                    data={"when": when_str, "file": source_file},
                )
                self._append_node(fork)
                self.edges.append(GraphEdge(id=self._eid(), source=cur, target=fork.id, kind=EdgeKind.next))
                merge_node = GraphNode(
                    id=merge_after,
                    kind=NodeKind.Unknown,
                    label="merge",
                    data={"synthetic": True},
                )
                self._append_node(merge_node)

                tn = GraphNode(
                    id=self._nid("task"),
                    kind=NodeKind.Task,
                    label=label,
                    data={
                        "file": source_file,
                        "when": when_str,
                        "module": mk,
                        "fqcn": fq,
                        "task": {k: item[k] for k in list(item)[:30]},
                    },
                    metadata=_task_metadata(mk, fq),
                )
                self._append_node(tn)
                self.edges.append(GraphEdge(id=self._eid(), source=fork.id, target=tn.id, kind=EdgeKind.on_true, label="run"))
                self.edges.append(GraphEdge(id=self._eid(), source=tn.id, target=merge_node.id, kind=EdgeKind.next))
                self.edges.append(
                    GraphEdge(id=self._eid(), source=fork.id, target=merge_node.id, kind=EdgeKind.on_false, label="skip")
                )
                cur = merge_node.id
            else:
                tn = GraphNode(
                    id=self._nid("task"),
                    kind=NodeKind.Task,
                    label=label,
                    data={
                        "file": source_file,
                        "module": mk,
                        "fqcn": fq,
                        "task": {k: item[k] for k in list(item)[:30]},
                    },
                    metadata=_task_metadata(mk, fq),
                )
                self._append_node(tn)
                self.edges.append(GraphEdge(id=self._eid(), source=cur, target=tn.id, kind=EdgeKind.next))
                cur = tn.id
        return cur

    def _expand_task_file(
        self,
        cur: str,
        directive: str,
        path_raw: Any,
        play_collections: list[str],
        source_file: str,
        *,
        first_edge_kind: EdgeKind = EdgeKind.next,
        first_edge_label: str | None = None,
    ) -> str:
        path = _literal_import_path(path_raw)
        inc = GraphNode(
            id=self._nid("include"),
            kind=NodeKind.Include,
            label=f"{directive}: {path or path_raw}",
            data={directive: path_raw, "path": path},
        )
        self.edges.append(
            GraphEdge(
                id=self._eid(),
                source=cur,
                target=inc.id,
                kind=first_edge_kind,
                label=first_edge_label,
            )
        )
        with self._scope(inc):
            self._append_node(inc)
            if path:
                resolved = self._resolve_task_file_path(path, source_file)
                if resolved and resolved.is_file():
                    rel = self._rel_from_any_root(resolved)
                    inc.data["tasks_file"] = rel
                    nested = load_yaml(resolved)
                    nlist = nested if isinstance(nested, list) else []
                    return self._walk_tasks(nlist, inc.id, play_collections, rel)
                self.on_warning(f"{directive} file not found: {path}")
                return inc.id
            if directive == "include_tasks":
                self.on_warning("include_tasks may be dynamic; graph incomplete")
            else:
                self.on_warning("import_tasks uses templated path")
            return inc.id

    def _expand_role(
        self,
        cur: str,
        directive: str,
        role_args: dict[str, Any],
        play_collections: list[str],
        source_file: str,
        *,
        first_edge_kind: EdgeKind = EdgeKind.next,
        first_edge_label: str | None = None,
    ) -> str:
        name_raw = role_args.get("name")
        if not isinstance(name_raw, str) or not name_raw.strip():
            self.on_warning(f"{directive} missing static role name")
            return cur
        if "{{" in name_raw or "{%" in name_raw:
            self.on_warning(f"{directive} uses templated role name; graph incomplete")
            return cur
        role_name = name_raw.strip()
        tasks_from_raw = role_args.get("tasks_from")
        tasks_from: str | None
        if tasks_from_raw is None:
            tasks_from = None
        elif isinstance(tasks_from_raw, str):
            tasks_from = _literal_import_path(tasks_from_raw)
            if tasks_from is None and tasks_from_raw:
                self.on_warning(f"{directive} tasks_from may be dynamic for role {role_name}")
        else:
            tasks_from = None

        rn = GraphNode(
            id=self._nid("role"),
            kind=NodeKind.Role,
            label=f"{directive}: {role_name}",
            data={
                directive: role_args,
                "role": role_name,
                "file": source_file,
                "tasks_from": tasks_from_raw,
            },
        )
        self.edges.append(
            GraphEdge(
                id=self._eid(),
                source=cur,
                target=rn.id,
                kind=first_edge_kind,
                label=first_edge_label,
            )
        )
        with self._scope(rn):
            self._append_node(rn)
            resolved = self._resolve_role_tasks_file(role_name, tasks_from)
            if resolved and resolved.is_file():
                rel = self._rel_from_any_root(resolved)
                rn.data["tasks_file"] = rel
                nested = load_yaml(resolved)
                nlist = nested if isinstance(nested, list) else []
                return self._walk_tasks(nlist, rn.id, play_collections, rel)
            self.on_warning(f"{directive} tasks not found for role {role_name}")
            return rn.id

    def _looks_like_role_task(self, item: dict[str, Any]) -> bool:
        # role as dict without 'role' key but with role parameters - skip for MVP
        return False

    def _walk_block(self, item: dict[str, Any], prev_id: str, play_collections: list[str], source_file: str) -> str:
        bn = GraphNode(
            id=self._nid("block"),
            kind=NodeKind.Block,
            label=item.get("name") or "block",
            data={"file": source_file, "name": item.get("name")},
        )
        self.edges.append(GraphEdge(id=self._eid(), source=prev_id, target=bn.id, kind=EdgeKind.next))
        with self._scope(bn):
            self._append_node(bn)
            inner = item.get("block")
            cur = bn.id
            if isinstance(inner, list):
                cur = self._walk_tasks(inner, cur, play_collections, source_file)
            rescue = item.get("rescue")
            if isinstance(rescue, list) and rescue:
                rn = GraphNode(
                    id=self._nid("rescue"),
                    kind=NodeKind.Rescue,
                    label="rescue",
                    data={"file": source_file},
                )
                self._append_node(rn)
                self.edges.append(GraphEdge(id=self._eid(), source=cur, target=rn.id, kind=EdgeKind.rescue))
                cur = self._walk_tasks(rescue, rn.id, play_collections, source_file)
            always = item.get("always")
            if isinstance(always, list) and always:
                an = GraphNode(
                    id=self._nid("always"),
                    kind=NodeKind.Always,
                    label="always",
                    data={"file": source_file},
                )
                self._append_node(an)
                self.edges.append(GraphEdge(id=self._eid(), source=cur, target=an.id, kind=EdgeKind.always))
                cur = self._walk_tasks(always, an.id, play_collections, source_file)
            return cur

    def _filesystem_collection(self, namespace: str, name: str) -> Path | None:
        rel = Path("collections/ansible_collections") / namespace / name
        for root in [self.repo_root, *self.extra_roots]:
            p = root / rel
            if p.is_dir():
                return p
        return None

    def _collection_manifest(self) -> list[CollectionResolution]:
        out: list[CollectionResolution] = []
        seen: set[str] = set()
        for fq in sorted(self.fqcn_seen):
            m = re.match(r"^([a-z0-9_]+)\.([a-z0-9_]+)\.(.+)$", fq, re.I)
            if not m:
                continue
            ns, coll, _mod = m.group(1), m.group(2), m.group(3)
            key = f"{ns}.{coll}"
            if key in seen:
                continue
            seen.add(key)
            if ns == "ansible" and coll == "builtin":
                out.append(
                    CollectionResolution(
                        fqcn_prefix=key,
                        namespace=ns,
                        name=coll,
                        source="local",
                        path=None,
                    )
                )
                continue
            if key in self.galaxy_collection_paths:
                gp = self.galaxy_collection_paths[key]
                out.append(
                    CollectionResolution(
                        fqcn_prefix=key,
                        namespace=ns,
                        name=coll,
                        source="galaxy",
                        path=str(gp),
                    )
                )
                continue
            local = self._filesystem_collection(ns, coll)
            if local:
                out.append(
                    CollectionResolution(
                        fqcn_prefix=key,
                        namespace=ns,
                        name=coll,
                        source="local",
                        path=str(local),
                    )
                )
            else:
                out.append(
                    CollectionResolution(
                        fqcn_prefix=key,
                        namespace=ns,
                        name=coll,
                        source="missing",
                        warning="Collection not present locally; Galaxy fetch attempted separately",
                    )
                )
        return out


def build_route_graph(
    repo_root: Path,
    playbook_rel: str,
    extra_collection_roots: list[Path] | None = None,
    galaxy_collection_paths: dict[str, Path] | None = None,
) -> tuple[RouteGraph, list[str]]:
    warnings: list[str] = []

    def w(msg: str) -> None:
        warnings.append(msg)

    b = _GraphBuilder(
        repo_root,
        playbook_rel,
        list(extra_collection_roots or []),
        dict(galaxy_collection_paths or {}),
        w,
    )
    g = b.build()
    g.warnings.extend(warnings)
    return g, warnings
