# Backend changelog

All notable API and analysis changes for the Ansible Route Tree backend are documented here. For setup and tests, see [README.md](README.md).

**Entries**: Add a new dated section only when the user asks. Do not maintain an “Unreleased” section or pre-write future entries.

**Order**: Dated sections appear **newest first** (reverse chronological). When adding an entry, insert it **immediately below** the `---` after **Baseline** (or below the most recent dated section if Baseline is unchanged). Within the same date, place the new entry above other sections with that date unless the user specifies otherwise.

## Baseline

The backend is a **FastAPI** service that clones Ansible Git repositories into a workspace, discovers playbooks, and returns a static **route graph** (nodes and edges) for a chosen playbook. It also evaluates `when` expressions on fork nodes for a lightweight simulation pass.

**Stack**

- **FastAPI** + **Pydantic v2** for HTTP models and validation.
- **ruamel.yaml** for playbook YAML parsing (`ansible/parse.py`).
- **GitPython** for repository clone (`ingest/git_clone.py`).
- **jsonschema** — route graph JSON is validated in tests against `tests/fixtures/graph_schema.json`.

**HTTP API**

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/health` | Liveness check |
| `POST` | `/sessions/analyze` | Clone repo, discover playbooks, create session |
| `GET` | `/sessions/{id}/graph?playbook=…` | Build and return `RouteGraph` for one playbook |
| `POST` | `/sessions/{id}/simulate` | Evaluate fork `when` clauses with `env` / `extra_vars` |

Sessions store the cloned repo path and playbook list in memory (`jobs/store.py`). Workspace root is configured via `ART_WORKSPACE_ROOT` (`config.py`).

**Route graph model**

- **`RouteGraph`** (`schemas.py`): `schema_version`, `playbook_path`, `nodes`, `edges`, `warnings`, `collections`.
- **`GraphNode`**: `id`, `kind` (`NodeKind` enum), `label`, `data` (kind-specific payload from the builder).
- **`GraphEdge`**: `source`, `target`, `kind` (`next`, `on_true`, `on_false`, `rescue`, `always`, `included_from`), optional `label`.
- Graph construction walks playbook YAML in execution order: plays, roles, tasks, blocks, imports, and conditional forks (`ansible/graph_builder.py`). Module FQCNs are collected for a `collections` manifest; Galaxy resolution is optional via `services/galaxy_resolve.py`.

**Code organization**

| Area | Location |
|------|----------|
| App entry, routes | `ansible_route_tree/main.py` |
| Request/response models | `ansible_route_tree/schemas.py` |
| Graph build orchestration | `ansible_route_tree/services/analysis.py` |
| YAML → graph | `ansible_route_tree/ansible/graph_builder.py` |
| FQCN / module keys | `ansible_route_tree/ansible/fqcn.py` |
| Playbook discovery | `ansible_route_tree/discovery/playbooks.py` |
| Fork simulation | `ansible_route_tree/simulate.py` |
| Tests | `backend/tests/` |

**Graph behavior (baseline)**

- Only plays with a `hosts` key are emitted as `Play` nodes; `import_playbook` and preamble entries are separate kinds.
- Tasks record module key and resolved FQCN in `data`; templated `import_tasks` / `include_tasks` paths produce warnings when not statically known.
- Role tasks are expanded from `roles/<name>/tasks/main.yml` when present on disk.

---

## 2026-05-25 — Play and include scope frames

**See also**: [Frontend changelog — same feature](../frontend/CHANGELOG.md#2026-05-25--play-and-include-scope-frames)

**Changes**

- **Include nesting metadata** — Scoped nodes may carry `metadata.include_depth` (0 = first include in a play) and `metadata.parent_include_id` (enclosing include id when depth > 0). Keys are exported as `INCLUDE_DEPTH_KEY` and `PARENT_INCLUDE_ID_KEY` in `schemas.py`.
- **JSON schema** — `tests/fixtures/graph_schema.json` allows `include_depth`, `parent_include_id`, and `play_id` on node metadata.
- **Tests** — `test_graph_nested_import_and_include_chain` asserts nested include depth and that nested tasks reference the outer include as parent.

**Related files**

| File | Role |
|------|------|
| `ansible_route_tree/schemas.py` | Metadata key constants |
| `ansible_route_tree/ansible/graph_builder.py` | `_attach_scope` include stack metadata |
| `tests/fixtures/graph_schema.json` | Schema for new metadata keys |
| `tests/test_route_tree.py` | Nested include metadata assertions |

---

## 2026-05-16 — import_role and include_role expansion

**See also**: [Frontend changelog — same feature](../frontend/CHANGELOG.md#2026-05-16--import_role-and-include_role-expansion)

**Changes**

- **`import_role` / `include_role`** — Static role includes (short or FQCN keys) expand into a `Role` node and nested tasks chained with `next` edges. `data.tasks_file` records the resolved tasks file (same pattern as task-file includes).
- **`tasks_from`** — Optional `tasks_from` on role includes, play `roles:` entries, and inline `role:` tasks resolves under `roles/{name}/tasks/` (or collection role paths).
- **Collection roles** — Role names in `namespace.collection.role` form resolve under `collections/ansible_collections/{ns}/{coll}/roles/{role}/tasks/`.
- **`when` on role includes** — Conditional `import_role` / `include_role` tasks use the same fork/merge structure as task includes.
- **Tests** — `playbooks/role_include.yml`, `roles/demo_role/`, and `test_graph_import_role_expands`.

**Related files**

| File | Role |
|------|------|
| `ansible_route_tree/ansible/graph_builder.py` | `_role_directive`, `_expand_role`, `_resolve_role_tasks_file` |
| `tests/fixtures/repos/with_includes/playbooks/role_include.yml` | import_role + include_role fixture |
| `tests/fixtures/repos/with_includes/roles/demo_role/` | Role tasks for expansion tests |
| `tests/test_route_tree.py` | `test_graph_import_role_expands` |

---

## 2026-05-16 — Include expansion and fork path visualization

**See also**: [Frontend changelog — same feature](../frontend/CHANGELOG.md#2026-05-16--include-expansion-and-fork-path-visualization)

**Changes**

- **`include_tasks` expansion** — Static `include_tasks` and `import_tasks` (short or FQCN module keys) now expand like `import_tasks`: `Include` node, then nested tasks chained with `next` edges. Included file path is stored on the Include node as `data.tasks_file` (no separate `TasksFile` hop for task-file includes).
- **Playbook-relative paths** — `_resolve_task_file_path()` resolves includes relative to the YAML file that references them, then falls back to the repo root.
- **`when` on includes** — Conditional includes emit fork/merge structure; merge nodes remain in the API graph with `data.synthetic: true` for join semantics.
- **Tests** — Fixture repo `tests/fixtures/repos/with_includes/` and tests for FQCN includes, nested import/include chains, and synthetic merge markers.

**Related files**

| File | Role |
|------|------|
| `ansible_route_tree/ansible/graph_builder.py` | `_task_file_directive`, `_expand_task_file`, path resolution |
| `tests/fixtures/repos/with_includes/` | Playbook and tasks include fixtures |
| `tests/test_route_tree.py` | Include expansion and merge assertions |

---

## 2026-05-16 — Node metadata for plays and tasks

**See also**: [Frontend changelog — same feature](../frontend/CHANGELOG.md#2026-05-16--node-metadata-for-plays-and-tasks)

**Changes**

- **`GraphNode.metadata`** — New optional field on each node (defaults to `{}`). Structured, display-oriented fields are kept separate from the full `data` blob.
- **Play nodes** — `metadata.hosts` is set to the raw Ansible `hosts` value from the play dict (string, list, or mapping).
- **Task nodes** — `metadata.module` is the resolved FQCN when available (e.g. `ansible.builtin.debug`), otherwise the YAML module key.
- **JSON schema** — `tests/fixtures/graph_schema.json` allows an optional `metadata` object on graph nodes.
- **Tests** — `test_graph_simple_fork` and `test_analyze_and_graph` assert play hosts and task module metadata on the simple fixture.

**Related files**

| File | Role |
|------|------|
| `ansible_route_tree/schemas.py` | `GraphNode.metadata` field |
| `ansible_route_tree/ansible/graph_builder.py` | `_play_metadata`, `_task_metadata`, population on Play/Task nodes |
| `tests/fixtures/graph_schema.json` | Schema for graph JSON validation |
| `tests/test_route_tree.py` | Unit assertions on metadata |
| `tests/test_api.py` | API response assertions on metadata |
