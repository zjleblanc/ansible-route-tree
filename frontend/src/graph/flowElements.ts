import { Position, type Edge, type Node } from "@xyflow/react";
import type { BranchChoice, GraphNode, RouteGraph } from "../types/routeGraph";
import { INACTIVE_EDGE_DASH, INACTIVE_EDGE_STROKE, NODE_DIM, PRIMARY_ACCENT } from "./constants";
import {
  activeEdgeIds,
  activeNodeIds,
  filterGraphByActiveNodes,
  type PathViewMode,
} from "./activePath";
import { collapseSyntheticNodes } from "./collapseSyntheticNodes";
import { isConditionalIncludeNode, isConditionalTaskNode, prepareDisplayGraph } from "./displayGraph";
import { nodeUnderSkippedInclude, skippedIncludeIds } from "./includeSkip";
import type { GraphLayoutDensity } from "./layoutSpacing";
import { layoutSpacingForDensity } from "./layoutSpacing";
import { layoutNodes, orderedPlayIds } from "./layoutNodes";
import { nodeChromeForKind } from "./nodeChrome";
import { nodeMetadataSubtitle } from "./nodeMetadata";
import { buildScopeGroupLayout } from "./scopeGroups";

export type BuildFlowOptions = {
  pathViewMode: PathViewMode;
  branchChoices: Record<string, BranchChoice>;
  setBranchChoice: (id: string, k: BranchChoice) => void;
  showGroupFrames: boolean;
  layoutDensity: GraphLayoutDensity;
};

function branchKey(n: GraphNode, choices: Record<string, BranchChoice>): BranchChoice {
  if (isConditionalTaskNode(n) || isConditionalIncludeNode(n)) {
    const fid = n.data?.forkId;
    if (typeof fid === "string") return choices[fid] ?? "on_true";
  }
  if (n.kind === "Fork") return choices[n.id] ?? "on_true";
  return "on_true";
}

export function buildFlowElements(
  g: RouteGraph,
  { pathViewMode, branchChoices, setBranchChoice, showGroupFrames, layoutDensity }: BuildFlowOptions,
): { nodes: Node[]; edges: Edge[] } {
  const collapsed = collapseSyntheticNodes(g);

  const playAnchorsById = new Map<string, GraphNode>();
  for (const n of collapsed.nodes) {
    if (n.kind === "Play") playAnchorsById.set(n.id, n);
  }

  let display = prepareDisplayGraph(collapsed, { showGroupFrames });

  const choices = branchChoices;
  const activeNodes = activeNodeIds(display, choices);
  const activeEdges = activeEdgeIds(display, choices);

  if (pathViewMode === "active") {
    display = filterGraphByActiveNodes(display, activeNodes);
  }

  const spacing = layoutSpacingForDensity(layoutDensity);
  const absolutePos = layoutNodes(display, layoutDensity);
  const { frameNodes, childPositions, parentFrameByNodeId } = buildScopeGroupLayout(
    display.nodes,
    absolutePos,
    {
      showFrames: showGroupFrames,
      hidePlayAnchors: showGroupFrames,
      playAnchorsById,
      spacing,
    },
  );

  const skippedIncludes = skippedIncludeIds(display.nodes, choices);

  const playOrder = orderedPlayIds(display);
  const playNavById = new Map(
    playOrder.map((playId, i) => [
      playId,
      {
        playId,
        nextPlayId: playOrder[i + 1] ?? null,
        isLastPlay: i === playOrder.length - 1,
      },
    ]),
  );
  for (const fr of frameNodes) {
    const groupId = fr.id.replace(/^group-frame-/, "");
    fr.data = { ...fr.data, inactive: skippedIncludes.has(groupId) };
    if (fr.data?.frameKind !== "play") continue;
    const playId = String(fr.data.playId ?? groupId);
    const nav = playNavById.get(playId);
    if (nav) fr.data = { ...fr.data, ...nav };
  }

  const contentNodes: Node[] = display.nodes.map((n) => {
    const chrome = nodeChromeForKind(n.kind);
    const parentId = parentFrameByNodeId.get(n.id);

    const forkId =
      typeof n.data?.forkId === "string"
        ? n.data.forkId
        : n.kind === "Fork"
          ? n.id
          : undefined;
    const activeBranch = branchKey(n, choices);
    const skippedInclude = nodeUnderSkippedInclude(n, skippedIncludes);
    const inactive =
      skippedInclude ||
      (pathViewMode === "all" && !activeNodes.has(n.id) && n.kind !== "Fork");

    const base = {
      id: n.id,
      position: childPositions.get(n.id) || { x: 0, y: 0 },
      parentId,
      data: {
        label: `${n.kind}: ${n.label}`,
        subtitle: nodeMetadataSubtitle(n),
        kind: n.kind,
        raw: n.data,
        metadata: n.metadata ?? {},
        outlineColor: chrome.outline,
        minimapFill: chrome.minimap,
        whenExpr: isConditionalTaskNode(n) || isConditionalIncludeNode(n)
          ? String(n.data?.when ?? "")
          : n.kind === "Fork"
            ? String(n.data.when ?? "")
            : undefined,
        forkId,
        activeBranch,
        inactive,
        onPick: (k: string) => {
          const key = forkId ?? (n.kind === "Fork" ? n.id : n.id);
          setBranchChoice(key, k as BranchChoice);
        },
        pathViewMode,
      },
    };

    if (isConditionalTaskNode(n) || isConditionalIncludeNode(n)) {
      return {
        ...base,
        type: "conditionalTask",
        ...NODE_DIM.conditionalTask,
        style: parentId ? { zIndex: 1 } : undefined,
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
      };
    }
    if (n.kind === "Fork") {
      return {
        ...base,
        type: "fork",
        ...NODE_DIM.fork,
        style: parentId ? { zIndex: 1 } : undefined,
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
      };
    }
    return {
      ...base,
      type: "art",
      ...NODE_DIM.art,
      style: parentId ? { zIndex: 1 } : undefined,
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
    };
  });

  const nodes: Node[] = [...frameNodes, ...contentNodes];

  const edges: Edge[] = display.edges
    .filter((e) => pathViewMode === "all" || activeEdges.has(e.id))
    .map((e) => {
      const inactive = pathViewMode === "all" && !activeEdges.has(e.id);
      return {
        id: e.id,
        type: "straight",
        source: e.source,
        target: e.target,
        animated: !inactive,
        style: inactive
          ? {
              stroke: INACTIVE_EDGE_STROKE,
              strokeWidth: 2,
              strokeDasharray: INACTIVE_EDGE_DASH,
            }
          : { stroke: PRIMARY_ACCENT, strokeWidth: 2 },
        sourceHandle: e.kind === "on_true" || e.kind === "on_false" ? e.kind : undefined,
      };
    });

  return { nodes, edges };
}
