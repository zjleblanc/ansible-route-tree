/** Playbook entry returned from POST /sessions/analyze */
export type PlaybookInfo = { path: string; name: string };

/** Scope metadata on graph nodes (from backend graph_builder). */
export type NodeScopeMetadata = {
  scope_depth?: number;
  group_id?: string | null;
  group_kind?: string | null;
  play_id?: string | null;
  include_depth?: number | null;
  parent_include_id?: string | null;
};

/** Node in the route graph JSON from GET /sessions/:id/graph */
export type GraphNode = {
  id: string;
  kind: string;
  label: string;
  data: Record<string, unknown>;
  metadata?: NodeScopeMetadata & Record<string, unknown>;
};

export type GraphEdge = {
  id: string;
  source: string;
  target: string;
  kind: string;
  label?: string | null;
};

export type RouteGraph = {
  schema_version: number;
  playbook_path: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  warnings: string[];
  collections: Array<{
    fqcn_prefix: string;
    namespace: string;
    name: string;
    source: string;
    path?: string | null;
    warning?: string | null;
  }>;
};

/** POST /sessions/:id/simulate response item */
export type ForkEval = {
  fork_node_id: string;
  when_expression: string | null;
  result: boolean | null;
  reason: string | null;
};

export type BranchChoice = "on_true" | "on_false";
