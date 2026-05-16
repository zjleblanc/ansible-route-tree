import type { Node, Viewport } from "@xyflow/react";
import { GRAPH_ROOT_FOCUS } from "./constants";

/** Viewport that places the playbook (root) node near the top-left of the pane. */
export function viewportFocusedOnRootNode(root: Node): Viewport {
  const { zoom, paddingLeft, paddingTop, containerBuffer } = GRAPH_ROOT_FOCUS;
  const insetLeft = paddingLeft + containerBuffer;
  const insetTop = paddingTop + containerBuffer;
  return {
    x: insetLeft - root.position.x * zoom,
    y: insetTop - root.position.y * zoom,
    zoom,
  };
}

export function rootFlowNode(nodes: Node[], rootId: string | null): Node | undefined {
  if (!rootId) return undefined;
  return nodes.find((n) => n.id === rootId);
}
