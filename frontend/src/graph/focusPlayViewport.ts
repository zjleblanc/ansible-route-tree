import type { Node, Viewport } from "@xyflow/react";
import { GRAPH_ROOT_FOCUS } from "./constants";

export type ViewportInsets = {
  paddingLeft?: number;
  paddingTop?: number;
  containerBuffer?: number;
  zoom?: number;
};

/** Viewport that places the top of a play scope frame near the top-left of the pane. */
export function viewportForPlayTop(playFrameNode: Node, insets?: ViewportInsets): Viewport {
  const {
    zoom = GRAPH_ROOT_FOCUS.zoom,
    paddingLeft = GRAPH_ROOT_FOCUS.paddingLeft,
    paddingTop = GRAPH_ROOT_FOCUS.paddingTop,
    containerBuffer = GRAPH_ROOT_FOCUS.containerBuffer,
  } = insets ?? {};
  const insetLeft = paddingLeft + containerBuffer;
  const insetTop = paddingTop + containerBuffer;
  return {
    x: insetLeft - playFrameNode.position.x * zoom,
    y: insetTop - playFrameNode.position.y * zoom,
    zoom,
  };
}
