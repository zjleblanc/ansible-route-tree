import type { GraphEdge, GraphNode, RouteGraph } from "../types/routeGraph";
import {
  LAYER_GAP_Y,
  NEST_INDENT_X,
  NODE_HORIZONTAL_GAP,
  PLAY_SECTION_GAP_Y,
} from "./constants";
import { layoutNodeSize } from "./nodeLayoutSize";

function scopeDepth(n: GraphNode): number {
  const d = n.metadata?.scope_depth;
  return typeof d === "number" && Number.isFinite(d) ? d : 0;
}

function playId(n: GraphNode): string | null {
  const pid = n.metadata?.play_id;
  return typeof pid === "string" && pid.length > 0 ? pid : null;
}

export type LayoutSection = {
  id: string;
  nodeIds: Set<string>;
};

/**
 * Preamble (no play_id) then one section per play in YAML/build order.
 */
export function partitionIntoSections(g: RouteGraph): LayoutSection[] {
  const sections: LayoutSection[] = [];
  const preambleIds = new Set<string>();
  const playSections = new Map<string, Set<string>>();
  const playOrder: string[] = [];

  for (const n of g.nodes) {
    const pid = playId(n);
    if (n.kind === "Play") {
      if (!playSections.has(n.id)) {
        playOrder.push(n.id);
        playSections.set(n.id, new Set([n.id]));
      }
      continue;
    }
    if (pid) {
      if (!playSections.has(pid)) {
        playOrder.push(pid);
        playSections.set(pid, new Set());
      }
      playSections.get(pid)!.add(n.id);
      continue;
    }
    preambleIds.add(n.id);
  }

  if (preambleIds.size > 0) {
    sections.push({ id: "preamble", nodeIds: preambleIds });
  }
  for (const pid of playOrder) {
    const ids = playSections.get(pid);
    if (ids && ids.size > 0) sections.push({ id: pid, nodeIds: ids });
  }

  const assigned = new Set<string>();
  for (const s of sections) for (const id of s.nodeIds) assigned.add(id);
  for (const n of g.nodes) {
    if (!assigned.has(n.id)) {
      let orphan = sections.find((s) => s.id === "orphan");
      if (!orphan) {
        orphan = { id: "orphan", nodeIds: new Set() };
        sections.push(orphan);
      }
      orphan.nodeIds.add(n.id);
    }
  }

  return sections;
}

/** First layout node in the first section (for viewport focus). */
export function graphRootNodeId(g: RouteGraph): string | null {
  if (g.nodes.length === 0) return null;
  const sections = partitionIntoSections(g);
  for (const section of sections) {
    const ids = [...section.nodeIds];
    if (ids.length === 0) continue;
    const roots = ids.filter((id) => {
      const inc = g.edges.filter((e) => e.target === id && section.nodeIds.has(e.source));
      return inc.length === 0;
    });
    if (roots.length > 0) return roots[0]!;
    return ids[0]!;
  }
  return g.nodes[0]!.id;
}

function layoutSection(
  g: RouteGraph,
  sectionIds: Set<string>,
  yOffset: number,
  orderIndex: Map<string, number>,
): { positions: Map<string, { x: number; y: number }>; maxY: number } {
  const pos = new Map<string, { x: number; y: number }>();
  const nodes = g.nodes.filter((n) => sectionIds.has(n.id));
  if (nodes.length === 0) return { positions: pos, maxY: yOffset };

  const ids = new Set(nodes.map((n) => n.id));
  const outgoing = new Map<string, GraphEdge[]>();
  const incoming = new Map<string, GraphEdge[]>();
  for (const id of ids) {
    outgoing.set(id, []);
    incoming.set(id, []);
  }
  for (const e of g.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) continue;
    outgoing.get(e.source)!.push(e);
    incoming.get(e.target)!.push(e);
  }

  const roots = [...ids].filter((id) => {
    const inc = (incoming.get(id) ?? []).filter((e) => ids.has(e.source));
    return inc.length === 0;
  });
  const stack = roots.length > 0 ? [...roots] : [[...ids][0]!];

  const reachable = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const e of outgoing.get(id) ?? []) stack.push(e.target);
  }

  const layer = new Map<string, number>();
  for (const id of reachable) layer.set(id, 0);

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
  for (const id of reachable) maxL = Math.max(maxL, layer.get(id) ?? 0);

  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const byLayer = new Map<number, string[]>();
  for (const id of reachable) {
    const L = layer.get(id) ?? 0;
    const arr = byLayer.get(L) ?? [];
    arr.push(id);
    byLayer.set(L, arr);
  }
  for (const [, arr] of byLayer) {
    arr.sort((a, b) => (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0));
  }

  const layerTops = new Map<number, number>();
  let yCursor = yOffset;
  for (let L = 0; L <= maxL; L++) {
    layerTops.set(L, yCursor);
    const arr = byLayer.get(L) ?? [];
    let rowMaxH = 0;
    for (const id of arr) {
      rowMaxH = Math.max(rowMaxH, layoutNodeSize(nodeById.get(id)!).h);
    }
    if (arr.length > 0) {
      yCursor += rowMaxH + LAYER_GAP_Y;
    }
  }

  for (let L = 0; L <= maxL; L++) {
    const arr = byLayer.get(L) ?? [];
    const y = layerTops.get(L) ?? yOffset;

    const byDepth = new Map<number, string[]>();
    for (const id of arr) {
      const D = scopeDepth(nodeById.get(id)!);
      const darr = byDepth.get(D) ?? [];
      darr.push(id);
      byDepth.set(D, darr);
    }

    for (const [D, depthNodes] of [...byDepth.entries()].sort((a, b) => a[0] - b[0])) {
      depthNodes.sort((a, b) => (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0));
      let xCursor = D * NEST_INDENT_X;
      for (const id of depthNodes) {
        const n = nodeById.get(id)!;
        const { w } = layoutNodeSize(n);
        pos.set(id, { x: xCursor, y });
        xCursor += w + NODE_HORIZONTAL_GAP;
      }
    }
  }

  let sectionMaxY = yOffset;
  for (const [id, p] of pos) {
    const h = layoutNodeSize(nodeById.get(id)!).h;
    sectionMaxY = Math.max(sectionMaxY, p.y + h);
  }

  for (const n of nodes) {
    if (reachable.has(n.id)) continue;
    const i = [...ids].indexOf(n.id);
    const { h } = layoutNodeSize(n);
    const y = yCursor + i * (h + LAYER_GAP_Y);
    pos.set(n.id, { x: scopeDepth(n) * NEST_INDENT_X, y });
    sectionMaxY = Math.max(sectionMaxY, y + h);
  }

  return { positions: pos, maxY: sectionMaxY };
}

/**
 * Vertical execution layers per play section; horizontal indent by scope_depth;
 * nodes at the same layer and depth are packed without overlap.
 */
export function layoutNodes(g: RouteGraph): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  if (g.nodes.length === 0) return pos;

  const orderIndex = new Map<string, number>();
  g.nodes.forEach((n, i) => orderIndex.set(n.id, i));

  const sections = partitionIntoSections(g);
  let yOffset = 0;

  for (const section of sections) {
    const { positions, maxY } = layoutSection(g, section.nodeIds, yOffset, orderIndex);
    for (const [id, p] of positions) pos.set(id, p);
    yOffset = maxY + PLAY_SECTION_GAP_Y;
  }

  return pos;
}
