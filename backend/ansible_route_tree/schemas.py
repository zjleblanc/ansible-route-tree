from __future__ import annotations

from enum import Enum
from typing import Any

from pydantic import BaseModel, Field


class EdgeKind(str, Enum):
    next = "next"
    on_true = "on_true"
    on_false = "on_false"
    rescue = "rescue"
    always = "always"
    included_from = "included_from"


# GraphNode.metadata keys for layout scope (see graph_builder._attach_scope).
SCOPE_DEPTH_KEY = "scope_depth"
GROUP_ID_KEY = "group_id"
GROUP_KIND_KEY = "group_kind"
PLAY_ID_KEY = "play_id"
INCLUDE_DEPTH_KEY = "include_depth"
PARENT_INCLUDE_ID_KEY = "parent_include_id"


class NodeKind(str, Enum):
    Playbook = "Playbook"
    Play = "Play"
    TasksFile = "TasksFile"
    Task = "Task"
    Role = "Role"
    Block = "Block"
    Rescue = "Rescue"
    Always = "Always"
    Include = "Include"
    ImportPlaybook = "ImportPlaybook"
    Fork = "Fork"
    Unknown = "Unknown"


class GraphNode(BaseModel):
    id: str
    kind: NodeKind
    label: str
    data: dict[str, Any] = Field(default_factory=dict)
    metadata: dict[str, Any] = Field(default_factory=dict)


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    kind: EdgeKind = EdgeKind.next
    label: str | None = None


class CollectionResolution(BaseModel):
    fqcn_prefix: str
    namespace: str
    name: str
    source: str  # local | galaxy | missing
    path: str | None = None
    galaxy_version: str | None = None
    warning: str | None = None


class AnalyzeRequest(BaseModel):
    git_url: str
    username: str | None = None
    password: str | None = None
    ref: str | None = "main"


class PlaybookInfo(BaseModel):
    path: str
    name: str


class AnalyzeResponse(BaseModel):
    session_id: str
    playbooks: list[PlaybookInfo]


class RouteGraph(BaseModel):
    schema_version: int = 1
    playbook_path: str
    nodes: list[GraphNode]
    edges: list[GraphEdge]
    warnings: list[str] = Field(default_factory=list)
    collections: list[CollectionResolution] = Field(default_factory=list)


class SimulateRequest(BaseModel):
    playbook: str
    env: dict[str, str] = Field(default_factory=dict)
    extra_vars: dict[str, Any] = Field(default_factory=dict)


class ForkEvaluation(BaseModel):
    fork_node_id: str
    when_expression: str | None
    result: bool | None  # None = unevaluable
    reason: str | None = None


class SimulateResponse(BaseModel):
    forks: list[ForkEvaluation]
