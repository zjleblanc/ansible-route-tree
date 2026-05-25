import type { BranchChoice, ForkEval, GraphEdge, RouteGraph } from "../types/routeGraph";
import {
  conditionalBranchForkId,
  isConditionalIncludeNode,
  isConditionalTaskNode,
} from "./displayGraph";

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

function effectiveBranch(forkId: string, choices: Record<string, BranchChoice>): BranchChoice {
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

/** Entry nodes (no incoming edges) — one per disconnected play section. */
function graphEntryRoots(g: RouteGraph): string[] {
  const targets = new Set(g.edges.map((e) => e.target));
  const roots = g.nodes.filter((n) => !targets.has(n.id)).map((n) => n.id);
  return roots.length > 0 ? roots : g.nodes[0] ? [g.nodes[0].id] : [];
}

/**
 * Node ids reachable when following chosen branches at forks / conditional tasks.
 */
export function activeNodeIds(g: RouteGraph, choices: Record<string, BranchChoice>): Set<string> {
  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const outgoing = outgoingMap(g);
  const active = new Set<string>();
  const queue = [...graphEntryRoots(g)];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (active.has(id)) continue;

    const node = nodeById.get(id);
    const outs = outgoing.get(id) ?? [];

    if (node && isConditionalTaskNode(node)) {
      const forkId = conditionalBranchForkId(node);
      const branch = forkId ? effectiveBranch(forkId, choices) : "on_true";
      if (branch === "on_true") active.add(id);
      for (const e of outs) {
        if (TRAVERSAL_EDGE_KINDS.has(e.kind)) queue.push(e.target);
      }
      continue;
    }

    if (node && isConditionalIncludeNode(node)) {
      const forkId = conditionalBranchForkId(node);
      const branch = forkId ? effectiveBranch(forkId, choices) : "on_true";
      if (branch === "on_true") {
        active.add(id);
        for (const e of outs) {
          if (TRAVERSAL_EDGE_KINDS.has(e.kind)) queue.push(e.target);
        }
      } else {
        const skip = outs.find((e) => e.kind === "on_false");
        if (skip) queue.push(skip.target);
      }
      continue;
    }

    active.add(id);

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
  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const outgoing = outgoingMap(g);
  const activeEdges = new Set<string>();
  const visited = new Set<string>();
  const queue = [...graphEntryRoots(g)];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);

    const node = nodeById.get(id);
    const outs = outgoing.get(id) ?? [];

    if (node && isConditionalTaskNode(node)) {
      const forkId = conditionalBranchForkId(node);
      const branch = forkId ? effectiveBranch(forkId, choices) : "on_true";
      if (branch === "on_true") {
        for (const e of outs) {
          if (TRAVERSAL_EDGE_KINDS.has(e.kind)) {
            activeEdges.add(e.id);
            queue.push(e.target);
          }
        }
      } else {
        for (const e of outs) {
          if (TRAVERSAL_EDGE_KINDS.has(e.kind)) queue.push(e.target);
        }
      }
      continue;
    }

    if (node && isConditionalIncludeNode(node)) {
      const forkId = conditionalBranchForkId(node);
      const branch = forkId ? effectiveBranch(forkId, choices) : "on_true";
      if (branch === "on_true") {
        for (const e of outs) {
          if (TRAVERSAL_EDGE_KINDS.has(e.kind)) {
            activeEdges.add(e.id);
            queue.push(e.target);
          }
        }
      } else {
        const skip = outs.find((e) => e.kind === "on_false");
        if (skip) {
          activeEdges.add(skip.id);
          queue.push(skip.target);
        }
      }
      continue;
    }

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
