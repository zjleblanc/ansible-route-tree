import type { GraphEdge, RouteGraph } from "../types/routeGraph";

function isSyntheticMerge(node: RouteGraph["nodes"][number]): boolean {
  return node.data?.synthetic === true;
}

function expandTargets(
  nodeId: string,
  syntheticIds: Set<string>,
  outgoing: Map<string, GraphEdge[]>,
): string[] {
  if (!syntheticIds.has(nodeId)) return [nodeId];
  const outs = outgoing.get(nodeId) ?? [];
  if (outs.length === 0) return [];
  return outs.flatMap((e) => expandTargets(e.target, syntheticIds, outgoing));
}

/**
 * Removes synthetic merge/join nodes from the graph and rewires edges through them.
 * Used for display and layout only; the API graph retains merge nodes for structure.
 */
export function collapseSyntheticNodes(g: RouteGraph): RouteGraph {
  const syntheticIds = new Set(g.nodes.filter(isSyntheticMerge).map((n) => n.id));
  if (syntheticIds.size === 0) return g;

  const outgoing = new Map<string, GraphEdge[]>();
  for (const n of g.nodes) outgoing.set(n.id, []);
  for (const e of g.edges) {
    if (!outgoing.has(e.source)) outgoing.set(e.source, []);
    outgoing.get(e.source)!.push(e);
  }

  const seen = new Set<string>();
  const newEdges: GraphEdge[] = [];

  for (const e of g.edges) {
    if (syntheticIds.has(e.source)) continue;
    if (!syntheticIds.has(e.target)) {
      newEdges.push(e);
      continue;
    }
    for (const target of expandTargets(e.target, syntheticIds, outgoing)) {
      const key = `${e.source}\0${target}\0${e.kind}\0${e.label ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      newEdges.push({
        ...e,
        id: `${e.id}_c_${target}`,
        target,
      });
    }
  }

  return {
    ...g,
    nodes: g.nodes.filter((n) => !syntheticIds.has(n.id)),
    edges: newEdges,
  };
}
