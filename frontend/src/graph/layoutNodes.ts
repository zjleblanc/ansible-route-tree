import type { GraphEdge, RouteGraph } from "../types/routeGraph";
import { LAYER_GAP_X, PLAY_ROW_GAP, WITHIN_PLAY_STACK_Y } from "./constants";

/** Playbook node id, or the first node with no incoming edges. */
export function graphRootNodeId(g: RouteGraph): string | null {
  if (g.nodes.length === 0) return null;
  const incoming = new Set(g.edges.map((e) => e.target));
  return (
    g.nodes.find((n) => n.kind === "Playbook")?.id ??
    g.nodes.find((n) => !incoming.has(n.id))?.id ??
    g.nodes[0]!.id
  );
}

/**
 * Longest-path horizontal layers from the Playbook root, plus one vertical lane per play:
 * band 0 = preamble (playbook / imports before the first hosts play); band n matches the
 * n-th `Play` in YAML order.
 */
export function layoutNodes(g: RouteGraph): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  if (g.nodes.length === 0) return pos;

  const ids = new Set(g.nodes.map((n) => n.id));
  const outgoing = new Map<string, GraphEdge[]>();
  const incoming = new Map<string, GraphEdge[]>();
  for (const n of g.nodes) {
    outgoing.set(n.id, []);
    incoming.set(n.id, []);
  }
  for (const e of g.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) continue;
    outgoing.get(e.source)!.push(e);
    incoming.get(e.target)!.push(e);
  }

  const root = graphRootNodeId(g) ?? g.nodes[0]!.id;

  const reachable = new Set<string>();
  const stack = [root];
  while (stack.length) {
    const id = stack.pop()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const e of outgoing.get(id) ?? []) stack.push(e.target);
  }

  const layer = new Map<string, number>();
  for (const id of reachable) layer.set(id, 0);
  layer.set(root, 0);

  const indeg = new Map<string, number>();
  for (const id of reachable) {
    let c = 0;
    for (const e of incoming.get(id) ?? []) if (reachable.has(e.source)) c += 1;
    indeg.set(id, c);
  }

  const queue: string[] = [];
  for (const id of reachable) if ((indeg.get(id) ?? 0) === 0) queue.push(id);
  const topo: string[] = [];
  while (queue.length) {
    const v = queue.shift()!;
    topo.push(v);
    for (const e of outgoing.get(v) ?? []) {
      if (!reachable.has(e.target)) continue;
      const next = (indeg.get(e.target) ?? 0) - 1;
      indeg.set(e.target, next);
      if (next === 0) queue.push(e.target);
    }
  }

  for (const v of topo) {
    let L = 0;
    for (const e of incoming.get(v) ?? []) {
      if (!reachable.has(e.source)) continue;
      L = Math.max(L, (layer.get(e.source) ?? 0) + 1);
    }
    layer.set(v, L);
  }

  let maxL = 0;
  for (const v of topo) maxL = Math.max(maxL, layer.get(v) ?? 0);

  const seenTopo = new Set(topo);
  let extra = 0;
  for (const id of reachable) {
    if (!seenTopo.has(id)) {
      extra += 1;
      layer.set(id, maxL + extra);
    }
  }
  for (const id of reachable) maxL = Math.max(maxL, layer.get(id) ?? 0);

  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const orderedPlayIds = g.nodes.filter((n) => n.kind === "Play").map((n) => n.id);
  const playOrdinal = new Map(orderedPlayIds.map((id, i) => [id, i]));

  const playBand = new Map<string, number>();
  for (const id of reachable) playBand.set(id, 0);

  for (const v of topo) {
    const n = nodeById.get(v);
    if (n?.kind === "Play") {
      playBand.set(v, playOrdinal.get(v) ?? 0);
    } else {
      let b = 0;
      for (const e of incoming.get(v) ?? []) {
        if (!reachable.has(e.source)) continue;
        b = Math.max(b, playBand.get(e.source) ?? 0);
      }
      playBand.set(v, b);
    }
  }

  for (const id of reachable) {
    if (seenTopo.has(id)) continue;
    let b = 0;
    for (const e of incoming.get(id) ?? []) {
      if (!reachable.has(e.source)) continue;
      b = Math.max(b, playBand.get(e.source) ?? 0);
    }
    playBand.set(id, b);
  }

  const orderIndex = new Map<string, number>();
  g.nodes.forEach((n, i) => orderIndex.set(n.id, i));

  const byBandLayer = new Map<string, string[]>();
  for (const id of reachable) {
    const B = playBand.get(id) ?? 0;
    const L = layer.get(id) ?? 0;
    const key = `${B},${L}`;
    const arr = byBandLayer.get(key) ?? [];
    arr.push(id);
    byBandLayer.set(key, arr);
  }
  for (const [, arr] of byBandLayer) {
    arr.sort((a, b) => (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0));
  }

  for (const [key, arr] of byBandLayer) {
    const [bStr, lStr] = key.split(",");
    const B = Number(bStr);
    const L = Number(lStr);
    arr.forEach((id, slot) => {
      pos.set(id, {
        x: L * LAYER_GAP_X,
        y: B * PLAY_ROW_GAP + slot * WITHIN_PLAY_STACK_Y,
      });
    });
  }

  const orphans = g.nodes.filter((n) => !reachable.has(n.id));
  orphans.forEach((n, i) => {
    pos.set(n.id, { x: (maxL + 1) * LAYER_GAP_X + i * 40, y: i * WITHIN_PLAY_STACK_Y });
  });

  return pos;
}
