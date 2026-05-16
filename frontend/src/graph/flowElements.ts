import { Position, type Edge, type Node } from "@xyflow/react";
import type { BranchChoice, RouteGraph } from "../types/routeGraph";
import { INACTIVE_EDGE_DASH, INACTIVE_EDGE_STROKE, NODE_DIM, PRIMARY_ACCENT } from "./constants";
import {
  activeEdgeIds,
  activeNodeIds,
  filterGraphByActiveNodes,
  type PathViewMode,
} from "./activePath";
import { collapseSyntheticNodes } from "./collapseSyntheticNodes";
import { layoutNodes } from "./layoutNodes";
import { nodeChromeForKind } from "./nodeChrome";
import { nodeMetadataSubtitle } from "./nodeMetadata";

export type BuildFlowOptions = {
  pathViewMode: PathViewMode;
  branchChoices: Record<string, BranchChoice>;
  setBranchChoice: (id: string, k: BranchChoice) => void;
};

export function buildFlowElements(
  g: RouteGraph,
  { pathViewMode, branchChoices, setBranchChoice }: BuildFlowOptions,
): { nodes: Node[]; edges: Edge[] } {
  const collapsed = collapseSyntheticNodes(g);
  const choices = branchChoices;

  const activeNodes = activeNodeIds(collapsed, choices);
  const activeEdges = activeEdgeIds(collapsed, choices);

  const display =
    pathViewMode === "active" ? filterGraphByActiveNodes(collapsed, activeNodes) : collapsed;

  const pos = layoutNodes(display);
  const nodes: Node[] = display.nodes.map((n) => {
    const chrome = nodeChromeForKind(n.kind);
    const base = {
      id: n.id,
      position: pos.get(n.id) || { x: 0, y: 0 },
      data: {
        label: `${n.kind}: ${n.label}`,
        subtitle: nodeMetadataSubtitle(n),
        kind: n.kind,
        raw: n.data,
        metadata: n.metadata ?? {},
        outlineColor: chrome.outline,
        minimapFill: chrome.minimap,
        whenExpr: n.kind === "Fork" ? n.data.when : undefined,
        activeBranch: choices[n.id] || "on_true",
        onPick: (k: string) => setBranchChoice(n.id, k as BranchChoice),
        pathViewMode,
      },
    };
    if (n.kind === "Fork") {
      return {
        ...base,
        type: "fork",
        ...NODE_DIM.fork,
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      };
    }
    return {
      ...base,
      type: "art",
      ...NODE_DIM.art,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    };
  });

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
