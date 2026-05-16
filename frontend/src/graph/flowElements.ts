import { Position, type Edge, type Node } from "@xyflow/react";
import type { BranchChoice, RouteGraph } from "../types/routeGraph";
import { NODE_DIM, PRIMARY_ACCENT } from "./constants";
import { layoutNodes } from "./layoutNodes";
import { nodeChromeForKind } from "./nodeChrome";
import { nodeMetadataSubtitle } from "./nodeMetadata";

export function buildFlowElements(
  g: RouteGraph,
  branchChoices: Record<string, BranchChoice>,
  setBranchChoice: (id: string, k: BranchChoice) => void,
): { nodes: Node[]; edges: Edge[] } {
  const pos = layoutNodes(g);
  const nodes: Node[] = g.nodes.map((n) => {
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
        activeBranch: branchChoices[n.id] || "on_true",
        onPick: (k: string) => setBranchChoice(n.id, k as BranchChoice),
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

  const edges: Edge[] = g.edges.map((e) => {
    const isForkOut = e.kind === "on_true" || e.kind === "on_false";
    const forkId = isForkOut ? e.source : null;
    const chosen = forkId ? branchChoices[forkId] || "on_true" : null;
    const inactive = isForkOut && chosen && e.kind !== chosen;
    return {
      id: e.id,
      type: "straight",
      source: e.source,
      target: e.target,
      animated: !inactive,
      style: {
        stroke: inactive ? "#c7c7c7" : PRIMARY_ACCENT,
        strokeWidth: inactive ? 1 : 2,
        opacity: inactive ? 0.35 : 1,
      },
      sourceHandle: e.kind === "on_true" || e.kind === "on_false" ? e.kind : undefined,
    };
  });

  return { nodes, edges };
}
