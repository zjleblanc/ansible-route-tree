import type { Node } from "@xyflow/react";
import type { GraphNode } from "../types/routeGraph";
import { GROUP_FRAME_PAD } from "./constants";
import { formatPlayGroupLabel } from "./nodeMetadata";
import { layoutNodeSize } from "./nodeLayoutSize";

const INNER_FRAME_KINDS = new Set(["Block", "Include", "Role"]);

export function scopeGroupFrameId(groupId: string): string {
  return `group-frame-${groupId}`;
}

export type ScopeGroupLayoutOptions = {
  showFrames: boolean;
  hidePlayAnchors: boolean;
  playAnchorsById: Map<string, GraphNode>;
};

export type ScopeGroupLayout = {
  frameNodes: Node[];
  childPositions: Map<string, { x: number; y: number }>;
  /** React Flow parentId for content nodes (innermost scope frame, or play frame). */
  parentFrameByNodeId: Map<string, string>;
};

function playIdOf(n: GraphNode): string | null {
  const pid = n.metadata?.play_id;
  return typeof pid === "string" && pid.length > 0 ? pid : null;
}

function frameLabel(groupId: string, anchor: GraphNode, playAnchors: Map<string, GraphNode>): string {
  const gkind = anchor.metadata?.group_kind ?? anchor.kind;
  if (gkind === "Play" || playAnchors.has(groupId)) {
    const play = playAnchors.get(groupId) ?? anchor;
    return formatPlayGroupLabel(play);
  }
  return `${gkind}: ${anchor.label}`;
}

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

function emptyBounds(): Bounds {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

function extendBounds(b: Bounds, x: number, y: number, w: number, h: number): void {
  b.minX = Math.min(b.minX, x);
  b.minY = Math.min(b.minY, y);
  b.maxX = Math.max(b.maxX, x + w);
  b.maxY = Math.max(b.maxY, y + h);
}

function buildInnerFrame(
  groupId: string,
  members: GraphNode[],
  absolutePos: Map<string, { x: number; y: number }>,
  anchor: GraphNode,
  playAnchors: Map<string, GraphNode>,
): { frame: Node; childPositions: Map<string, { x: number; y: number }> } | null {
  const visible = members.filter((m) => absolutePos.has(m.id));
  if (visible.length === 0) return null;

  const pad = GROUP_FRAME_PAD;
  const headerH = 24;
  const bounds = emptyBounds();

  for (const m of visible) {
    const p = absolutePos.get(m.id)!;
    const { w, h } = layoutNodeSize(m);
    extendBounds(bounds, p.x, p.y, w, h);
  }

  if (!Number.isFinite(bounds.minX)) return null;

  const originX = bounds.minX - pad;
  const originY = bounds.minY - pad - headerH;
  const frameW = bounds.maxX - bounds.minX + pad * 2;
  const frameH = bounds.maxY - bounds.minY + pad * 2 + headerH;

  const rel = new Map<string, { x: number; y: number }>();
  for (const m of visible) {
    const p = absolutePos.get(m.id)!;
    rel.set(m.id, {
      x: p.x - originX + pad,
      y: p.y - originY + pad + headerH,
    });
  }

  const frame: Node = {
    id: scopeGroupFrameId(groupId),
    type: "scopeGroup",
    position: { x: originX, y: originY },
    data: { label: frameLabel(groupId, anchor, playAnchors), absW: frameW, absH: frameH },
    style: { width: frameW, height: frameH, zIndex: 0 },
    selectable: false,
    draggable: false,
    focusable: false,
  };

  return { frame, childPositions: rel };
}

/**
 * Play frames wrap every node with matching play_id; block/include/role frames nest inside the play.
 */
export function buildScopeGroupLayout(
  graphNodes: GraphNode[],
  absolutePos: Map<string, { x: number; y: number }>,
  { showFrames, hidePlayAnchors, playAnchorsById }: ScopeGroupLayoutOptions,
): ScopeGroupLayout {
  const childPositions = new Map(absolutePos);
  const parentFrameByNodeId = new Map<string, string>();

  if (!showFrames) {
    return { frameNodes: [], childPositions, parentFrameByNodeId };
  }

  const innerByGroup = new Map<string, GraphNode[]>();
  for (const n of graphNodes) {
    const gid = n.metadata?.group_id;
    const gkind = n.metadata?.group_kind;
    if (typeof gid !== "string" || !gid || typeof gkind !== "string" || !INNER_FRAME_KINDS.has(gkind)) {
      continue;
    }
    if (hidePlayAnchors && n.kind === "Play") continue;
    const list = innerByGroup.get(gid) ?? [];
    list.push(n);
    innerByGroup.set(gid, list);
  }

  const frameNodes: Node[] = [];
  const innerFrames = new Map<string, Node>();

  for (const [groupId, members] of innerByGroup) {
    const anchor = members.find((m) => m.id === groupId) ?? members[0]!;
    const built = buildInnerFrame(groupId, members, absolutePos, anchor, playAnchorsById);
    if (!built) continue;
    innerFrames.set(groupId, built.frame);
    frameNodes.push(built.frame);
    for (const [nid, p] of built.childPositions) {
      childPositions.set(nid, p);
      parentFrameByNodeId.set(nid, scopeGroupFrameId(groupId));
    }
  }

  const playIds = new Set<string>(playAnchorsById.keys());
  for (const n of graphNodes) {
    const pid = playIdOf(n);
    if (pid) playIds.add(pid);
  }

  for (const playId of playIds) {
    if (!playAnchorsById.has(playId) && !graphNodes.some((n) => n.kind === "Play" && n.id === playId)) {
      continue;
    }

    const playMembers = graphNodes.filter((n) => {
      if (playIdOf(n) !== playId) return false;
      if (hidePlayAnchors && n.kind === "Play") return false;
      return absolutePos.has(n.id);
    });

    const playInnerFrameIds = [...innerFrames.keys()].filter((gid) =>
      playMembers.some((n) => n.metadata?.group_id === gid),
    );

    const pad = GROUP_FRAME_PAD;
    const headerH = 40;
    const bounds = emptyBounds();

    for (const m of playMembers) {
      const p = absolutePos.get(m.id)!;
      const { w, h } = layoutNodeSize(m);
      extendBounds(bounds, p.x, p.y, w, h);
    }

    for (const gid of playInnerFrameIds) {
      const fr = innerFrames.get(gid)!;
      const { x, y } = fr.position;
      const w = Number(fr.style?.width ?? 0);
      const h = Number(fr.style?.height ?? 0);
      extendBounds(bounds, x, y, w, h);
    }

    if (!Number.isFinite(bounds.minX) || playMembers.length === 0) continue;

    const originX = bounds.minX - pad;
    const originY = bounds.minY - pad - headerH;
    const frameW = bounds.maxX - bounds.minX + pad * 2;
    const frameH = bounds.maxY - bounds.minY + pad * 2 + headerH;

    const playAnchor =
      playAnchorsById.get(playId) ??
      graphNodes.find((n) => n.id === playId) ??
      playMembers[0]!;

    const playFrame: Node = {
      id: scopeGroupFrameId(playId),
      type: "scopeGroup",
      position: { x: originX, y: originY },
      data: { label: frameLabel(playId, playAnchor, playAnchorsById) },
      style: { width: frameW, height: frameH, zIndex: -1 },
      selectable: false,
      draggable: false,
      focusable: false,
    };
    frameNodes.push(playFrame);

    for (const m of playMembers) {
      const innerGid = m.metadata?.group_id;
      const gkind = m.metadata?.group_kind;
      if (
        typeof innerGid === "string" &&
        innerGid &&
        typeof gkind === "string" &&
        INNER_FRAME_KINDS.has(gkind) &&
        innerFrames.has(innerGid)
      ) {
        continue;
      }
      const p = absolutePos.get(m.id)!;
      childPositions.set(m.id, {
        x: p.x - originX + pad,
        y: p.y - originY + pad + headerH,
      });
      parentFrameByNodeId.set(m.id, scopeGroupFrameId(playId));
    }

    for (const gid of playInnerFrameIds) {
      const fr = innerFrames.get(gid)!;
      const { x, y } = fr.position;
      fr.parentId = scopeGroupFrameId(playId);
      fr.position = {
        x: x - originX + pad,
        y: y - originY + pad + headerH,
      };
      fr.style = { ...fr.style, zIndex: 1 };
    }
  }

  return { frameNodes, childPositions, parentFrameByNodeId };
}
