import type { BranchChoice, ForkEval, GraphEdge, RouteGraph } from "../types/routeGraph";
import { graphRootNodeId } from "./layoutNodes";

export type PathViewMode = "all" | "active";

const TRAVERSAL_EDGE_KINDS = new Set(["next", "included_from", "rescue", "always"]);

export function branchChoiceFromForkHint(result: boolean | null): BranchChoice | null {
  if (result === true) return "on_true";
  if (result === false) return "on_false";
  return null;
}

/** Apply evaluate-forks results to branch toggles (unknown results are left unchanged). */
export function branchChoicesFromForkHints(
  manual: Record<string, BranchChoice>,
  forkHints: ForkEval[],
): Record<string, BranchChoice> {
  const merged = { ...manual };
  for (const f of forkHints) {
    const choice = branchChoiceFromForkHint(f.result);
    if (choice) merged[f.fork_node_id] = choice;
  }
  return merged;
}

function effectiveBranch(
  forkId: string,
  choices: Record<string, BranchChoice>,
): BranchChoice {
  return choices[forkId] ?? "on_true";
}

function outgoingMap(g: RouteGraph): Map<string, GraphEdge[]> {
  const outgoing = new Map<string, GraphEdge[]>();
  for (const n of g.nodes) outgoing.set(n.id, []);
  for (const e of g.edges) {
    if (!outgoing.has(e.source)) outgoing.set(e.source, []);
    outgoing.get(e.source)!.push(e);
  }
  return outgoing;
}

/**
 * Node ids reachable from the playbook root when following only the chosen branch at each fork.
 */
export function activeNodeIds(g: RouteGraph, choices: Record<string, BranchChoice>): Set<string> {
  const root = graphRootNodeId(g);
  if (!root) return new Set();

  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const outgoing = outgoingMap(g);
  const active = new Set<string>();
  const queue = [root];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (active.has(id)) continue;
    active.add(id);

    const node = nodeById.get(id);
    const outs = outgoing.get(id) ?? [];

    if (node?.kind === "Fork") {
      const branch = effectiveBranch(id, choices);
      const edge = outs.find((e) => e.kind === branch);
      if (edge) queue.push(edge.target);
      continue;
    }

    for (const e of outs) {
      if (TRAVERSAL_EDGE_KINDS.has(e.kind)) queue.push(e.target);
    }
  }

  return active;
}

/** Edge ids on the route when following chosen branches at each fork. */
export function activeEdgeIds(g: RouteGraph, choices: Record<string, BranchChoice>): Set<string> {
  const root = graphRootNodeId(g);
  if (!root) return new Set();

  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const outgoing = outgoingMap(g);
  const activeEdges = new Set<string>();
  const visited = new Set<string>();
  const queue = [root];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);

    const node = nodeById.get(id);
    const outs = outgoing.get(id) ?? [];

    if (node?.kind === "Fork") {
      const branch = effectiveBranch(id, choices);
      const edge = outs.find((e) => e.kind === branch);
      if (edge) {
        activeEdges.add(edge.id);
        queue.push(edge.target);
      }
      continue;
    }

    for (const e of outs) {
      if (TRAVERSAL_EDGE_KINDS.has(e.kind)) {
        activeEdges.add(e.id);
        queue.push(e.target);
      }
    }
  }

  return activeEdges;
}

export function filterGraphByActiveNodes(g: RouteGraph, active: Set<string>): RouteGraph {
  return {
    ...g,
    nodes: g.nodes.filter((n) => active.has(n.id)),
    edges: g.edges.filter((e) => active.has(e.source) && active.has(e.target)),
  };
}
