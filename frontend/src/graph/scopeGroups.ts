import type { Node } from "@xyflow/react";
import type { GraphNode } from "../types/routeGraph";
import type { ScopeFrameKind } from "./groupChrome";
import { layoutSpacingForDensity, type GraphLayoutSpacing } from "./layoutSpacing";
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
  spacing?: GraphLayoutSpacing;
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

function includeDepthOf(anchor: GraphNode): number {
  const d = anchor.metadata?.include_depth;
  return typeof d === "number" && Number.isFinite(d) ? d : 0;
}

function parentIncludeIdOf(anchor: GraphNode): string | null {
  const pid = anchor.metadata?.parent_include_id;
  return typeof pid === "string" && pid.length > 0 ? pid : null;
}

/** Include anchor node for its own scope (never placed inside its own frame). */
function isOwnIncludeAnchor(n: GraphNode): boolean {
  return n.kind === "Include" && n.metadata?.group_id === n.id;
}

/** Tasks and nested include entry nodes that belong inside a parent include frame. */
function includeFrameMembers(
  includeId: string,
  graphNodes: GraphNode[],
  innerByGroup: Map<string, GraphNode[]>,
): GraphNode[] {
  const tasks = (innerByGroup.get(includeId) ?? []).filter((m) => m.id !== includeId);
  const nestedAnchors = graphNodes.filter(
    (n) => n.kind === "Include" && parentIncludeIdOf(n) === includeId,
  );
  return [...tasks, ...nestedAnchors];
}

function frameKindForAnchor(anchor: GraphNode, playAnchors: Map<string, GraphNode>): ScopeFrameKind {
  const gkind = anchor.metadata?.group_kind ?? anchor.kind;
  if (gkind === "Play" || playAnchors.has(anchor.id)) return "play";
  if (gkind === "Include") return "include";
  if (gkind === "Block") return "block";
  return "role";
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

type FrameBuildResult = {
  frame: Node;
  childPositions: Map<string, { x: number; y: number }>;
  originX: number;
  originY: number;
};

function buildInnerFrame(
  groupId: string,
  members: GraphNode[],
  absolutePos: Map<string, { x: number; y: number }>,
  anchor: GraphNode,
  playAnchors: Map<string, GraphNode>,
  childFrames: Node[],
  spacing: GraphLayoutSpacing,
  frameOptions: { headerH?: number; footerH?: number } = {},
): FrameBuildResult | null {
  const visible = members.filter((m) => absolutePos.has(m.id));
  if (visible.length === 0 && childFrames.length === 0) return null;

  const padL = spacing.groupFramePad;
  const padR = spacing.groupFramePad + spacing.groupFrameInsetR;
  const padB = spacing.groupFramePad;
  const headerH = frameOptions.headerH ?? 24;
  const footerH = frameOptions.footerH ?? 0;
  const bounds = emptyBounds();

  for (const m of visible) {
    const p = absolutePos.get(m.id)!;
    const { w, h } = layoutNodeSize(m);
    extendBounds(bounds, p.x, p.y, w, h);
  }

  for (const fr of childFrames) {
    const { x, y } = fr.position;
    const w = Number(fr.style?.width ?? 0);
    const h = Number(fr.style?.height ?? 0);
    extendBounds(bounds, x, y, w, h);
  }

  if (!Number.isFinite(bounds.minX)) return null;

  const originX = bounds.minX - padL;
  const originY = bounds.minY - padL - headerH;

  const rel = new Map<string, { x: number; y: number }>();
  for (const m of visible) {
    const p = absolutePos.get(m.id)!;
    rel.set(m.id, {
      x: p.x - originX + padL,
      y: p.y - originY + padL + headerH,
    });
  }

  let contentMaxX = 0;
  let contentMaxY = 0;
  for (const m of visible) {
    const p = rel.get(m.id)!;
    const { w, h } = layoutNodeSize(m);
    contentMaxX = Math.max(contentMaxX, p.x + w);
    contentMaxY = Math.max(contentMaxY, p.y + h);
  }
  for (const fr of childFrames) {
    const relX = fr.position.x - originX + padL;
    const relY = fr.position.y - originY + padL + headerH;
    const fw = Number(fr.style?.width ?? 0);
    const fh = Number(fr.style?.height ?? 0);
    contentMaxX = Math.max(contentMaxX, relX + fw);
    contentMaxY = Math.max(contentMaxY, relY + fh);
  }

  const frameW = contentMaxX + padR;
  const frameH = contentMaxY + padB + footerH + spacing.groupFrameBottomExtra;

  const kind = frameKindForAnchor(anchor, playAnchors);
  const frame: Node = {
    id: scopeGroupFrameId(groupId),
    type: "scopeGroup",
    position: { x: originX, y: originY },
    data: {
      label: frameLabel(groupId, anchor, playAnchors),
      frameKind: kind,
      includeDepth: kind === "include" ? includeDepthOf(anchor) : undefined,
      absW: frameW,
      absH: frameH,
    },
    style: { width: frameW, height: frameH, zIndex: 0, overflow: "visible" },
    selectable: false,
    draggable: false,
    focusable: false,
  };

  return { frame, childPositions: rel, originX, originY };
}

function expandFrameToFitContent(
  frame: Node,
  graphNodes: GraphNode[],
  childPositions: Map<string, { x: number; y: number }>,
  memberIds: Iterable<string>,
  nestedFrames: Node[],
  spacing: GraphLayoutSpacing,
  frameOptions: { headerH?: number; footerH?: number } = {},
): void {
  const padR = spacing.groupFramePad + spacing.groupFrameInsetR;
  const padB = spacing.groupFramePad;
  const footerH = frameOptions.footerH ?? 0;
  const nodeById = new Map(graphNodes.map((n) => [n.id, n]));

  let contentMaxX = 0;
  let contentMaxY = 0;

  for (const id of memberIds) {
    const p = childPositions.get(id);
    const n = nodeById.get(id);
    if (!p || !n) continue;
    const { w, h } = layoutNodeSize(n);
    contentMaxX = Math.max(contentMaxX, p.x + w);
    contentMaxY = Math.max(contentMaxY, p.y + h);
  }

  for (const fr of nestedFrames) {
    if (fr.parentId !== frame.id) continue;
    contentMaxX = Math.max(contentMaxX, fr.position.x + Number(fr.style?.width ?? 0));
    contentMaxY = Math.max(contentMaxY, fr.position.y + Number(fr.style?.height ?? 0));
  }

  const frameW = contentMaxX + padR;
  const frameH = contentMaxY + padB + footerH + spacing.groupFrameBottomExtra;
  frame.style = { ...frame.style, width: frameW, height: frameH };
  frame.data = { ...frame.data, absW: frameW, absH: frameH };
}

function nestFrameUnderParent(
  fr: Node,
  parentGroupId: string,
  parentOriginX: number,
  parentOriginY: number,
  headerH: number,
  spacing: GraphLayoutSpacing,
): void {
  const { x, y } = fr.position;
  fr.parentId = scopeGroupFrameId(parentGroupId);
  fr.position = {
    x: x - parentOriginX + spacing.groupFramePad,
    y: y - parentOriginY + spacing.groupFramePad + headerH,
  };
  fr.style = { ...fr.style, zIndex: (Number(fr.style?.zIndex ?? 0) + 1) };
}

/**
 * Play frames wrap every node with matching play_id; includes nest deepest-first;
 * block/role frames stay flat inside the play.
 */
export function buildScopeGroupLayout(
  graphNodes: GraphNode[],
  absolutePos: Map<string, { x: number; y: number }>,
  { showFrames, hidePlayAnchors, playAnchorsById, spacing: spacingIn }: ScopeGroupLayoutOptions,
): ScopeGroupLayout {
  const spacing = spacingIn ?? layoutSpacingForDensity("comfortable");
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
  const padL = spacing.groupFramePad;

  for (const [groupId, members] of innerByGroup) {
    const anchor = members.find((m) => m.id === groupId) ?? members[0]!;
    const gkind = anchor.metadata?.group_kind ?? anchor.kind;
    if (gkind === "Include") continue;

    const built = buildInnerFrame(groupId, members, absolutePos, anchor, playAnchorsById, [], spacing);
    if (!built) continue;
    innerFrames.set(groupId, built.frame);
    frameNodes.push(built.frame);
    for (const [nid, p] of built.childPositions) {
      childPositions.set(nid, p);
      parentFrameByNodeId.set(nid, scopeGroupFrameId(groupId));
    }
  }

  const includeIds: string[] = [];
  const includeAnchorById = new Map<string, GraphNode>();
  for (const [groupId, members] of innerByGroup) {
    const anchor = members.find((m) => m.id === groupId) ?? members[0]!;
    if ((anchor.metadata?.group_kind ?? anchor.kind) !== "Include") continue;
    includeIds.push(groupId);
    includeAnchorById.set(groupId, anchor);
  }

  includeIds.sort((a, b) => includeDepthOf(includeAnchorById.get(b)!) - includeDepthOf(includeAnchorById.get(a)!));

  const includeBuilt = new Map<string, FrameBuildResult>();

  for (const includeId of includeIds) {
    const members = includeFrameMembers(includeId, graphNodes, innerByGroup);
    const anchor = includeAnchorById.get(includeId)!;
    const childIncludeFrames = includeIds
      .filter((cid) => parentIncludeIdOf(includeAnchorById.get(cid)!) === includeId)
      .map((cid) => innerFrames.get(cid)!)
      .filter(Boolean);

    const built = buildInnerFrame(
      includeId,
      members,
      absolutePos,
      anchor,
      playAnchorsById,
      childIncludeFrames,
      spacing,
    );
    if (!built) continue;

    includeBuilt.set(includeId, built);
    innerFrames.set(includeId, built.frame);
    frameNodes.push(built.frame);

    for (const [nid, p] of built.childPositions) {
      childPositions.set(nid, p);
      parentFrameByNodeId.set(nid, scopeGroupFrameId(includeId));
    }
  }

  const includeNestOrder = [...includeIds].sort(
    (a, b) => includeDepthOf(includeAnchorById.get(a)!) - includeDepthOf(includeAnchorById.get(b)!),
  );
  for (const includeId of includeNestOrder) {
    const anchor = includeAnchorById.get(includeId)!;
    const parentIncId = parentIncludeIdOf(anchor);
    if (!parentIncId) continue;
    const parentBuilt = includeBuilt.get(parentIncId);
    const childFrame = innerFrames.get(includeId);
    if (parentBuilt && childFrame) {
      nestFrameUnderParent(childFrame, parentIncId, parentBuilt.originX, parentBuilt.originY, 24, spacing);
    }
  }

  for (const includeId of includeIds) {
    const members = includeFrameMembers(includeId, graphNodes, innerByGroup);
    const frame = innerFrames.get(includeId);
    if (!frame) continue;
    expandFrameToFitContent(
      frame,
      graphNodes,
      childPositions,
      members.map((m) => m.id),
      frameNodes,
      spacing,
    );
  }

  for (const includeId of [...includeIds].reverse()) {
    const parentIncId = parentIncludeIdOf(includeAnchorById.get(includeId)!);
    if (!parentIncId) continue;
    const parentFrame = innerFrames.get(parentIncId);
    if (!parentFrame) continue;
    expandFrameToFitContent(
      parentFrame,
      graphNodes,
      childPositions,
      includeFrameMembers(parentIncId, graphNodes, innerByGroup).map((m) => m.id),
      frameNodes,
      spacing,
    );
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

    const playInnerFrameIds = [...innerFrames.keys()].filter((gid) => {
      const anchor =
        includeAnchorById.get(gid) ??
        innerByGroup.get(gid)?.find((m) => m.id === gid) ??
        innerByGroup.get(gid)?.[0];
      if (anchor && (anchor.metadata?.group_kind ?? anchor.kind) === "Include") {
        if (parentIncludeIdOf(anchor)) return false;
      }
      return playMembers.some((n) => n.metadata?.group_id === gid);
    });

    const playChildFrames = playInnerFrameIds.map((gid) => innerFrames.get(gid)!).filter(Boolean);
    const playAnchor =
      playAnchorsById.get(playId) ??
      graphNodes.find((n) => n.id === playId) ??
      playMembers[0]!;

    const playFrameMembers = playMembers.filter((m) => {
      const innerGid = m.metadata?.group_id;
      const gkind = m.metadata?.group_kind;
      if (
        typeof innerGid === "string" &&
        innerGid &&
        typeof gkind === "string" &&
        INNER_FRAME_KINDS.has(gkind) &&
        innerFrames.has(innerGid)
      ) {
        // Top-level include entry nodes live in the play frame, not their own include frame.
        if (isOwnIncludeAnchor(m) && !parentIncludeIdOf(m)) return true;
        return false;
      }
      return true;
    });

    const built = buildInnerFrame(
      playId,
      playFrameMembers,
      absolutePos,
      playAnchor,
      playAnchorsById,
      playChildFrames,
      spacing,
      { headerH: 40, footerH: spacing.playFrameFooterH },
    );
    if (!built || playMembers.length === 0) continue;

    const playFrame: Node = {
      ...built.frame,
      data: {
        ...built.frame.data,
        frameKind: "play" as const,
        playId,
      },
      style: { ...built.frame.style, zIndex: -1 },
    };
    frameNodes.push(playFrame);
    innerFrames.set(playId, playFrame);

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
        // Nested include anchors are parented under their parent include frame.
        if (isOwnIncludeAnchor(m) && parentIncludeIdOf(m)) continue;
        // Top-level include anchors stay in the play frame.
        if (isOwnIncludeAnchor(m) && !parentIncludeIdOf(m)) {
          /* fall through */
        } else {
          continue;
        }
      }
      const p = absolutePos.get(m.id)!;
      childPositions.set(m.id, {
        x: p.x - built.originX + padL,
        y: p.y - built.originY + padL + 40,
      });
      parentFrameByNodeId.set(m.id, scopeGroupFrameId(playId));
    }

    for (const gid of playInnerFrameIds) {
      const fr = innerFrames.get(gid)!;
      nestFrameUnderParent(fr, playId, built.originX, built.originY, 40, spacing);
    }

    expandFrameToFitContent(
      playFrame,
      graphNodes,
      childPositions,
      playFrameMembers.map((m) => m.id),
      frameNodes,
      spacing,
      { headerH: 40, footerH: spacing.playFrameFooterH },
    );
  }

  return { frameNodes, childPositions, parentFrameByNodeId };
}
