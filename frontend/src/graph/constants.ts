/** Horizontal step between execution layers (playbook order, left → right). */
export const LAYER_GAP_X = 320;
/** Vertical space between play lanes (preamble + one band per `Play` in YAML order). */
export const PLAY_ROW_GAP = 300;
/** Vertical offset when multiple nodes share the same layer within one play lane. */
export const WITHIN_PLAY_STACK_Y = 80;

/** Default node bounds for React Flow / MiniMap before DOM measure. */
export const NODE_DIM = { fork: { width: 260, height: 168 }, art: { width: 200, height: 72 } } as const;

/** Active edge / primary accent for React Flow (matches app primary teal). */
export const PRIMARY_ACCENT = "#37a3a3";
/** Inactive branch edges in “show all paths” (grey, dashed, not animated). */
export const INACTIVE_EDGE_STROKE = "#c7c7c7";
export const INACTIVE_EDGE_DASH = "7 5";

/** Initial viewport when a route graph loads: playbook node anchored toward the top-left. */
export const GRAPH_ROOT_FOCUS = {
  /** Base offset from the React Flow pane edge to the playbook node. */
  paddingLeft: 48,
  paddingTop: 48,
  /** Extra gap between the node box and the pane edge (on top of padding). */
  containerBuffer: 10,
  zoom: 0.85,
} as const;
