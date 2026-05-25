import type { GraphNode } from "../types/routeGraph";
import { NODE_DIM } from "./constants";
import { isConditionalIncludeNode, isConditionalTaskNode } from "./displayGraph";

/** Layout bounds used for positioning and group frame bbox (matches React Flow nodeTypes). */
export function layoutNodeSize(n: GraphNode): { w: number; h: number } {
  if (isConditionalTaskNode(n) || isConditionalIncludeNode(n)) {
    return { w: NODE_DIM.conditionalTask.width, h: NODE_DIM.conditionalTask.height };
  }
  if (n.kind === "Fork") {
    return { w: NODE_DIM.fork.width, h: NODE_DIM.fork.height };
  }
  return { w: NODE_DIM.art.width, h: NODE_DIM.art.height };
}
