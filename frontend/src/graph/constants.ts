/** Vertical step between execution layers (playbook order, top → bottom). */
export const LAYER_GAP_Y = 120;
/** Horizontal step per scope_depth (nesting indent to the right). */
export const NEST_INDENT_X = 220;
/** Horizontal gap between nodes at the same layer and scope_depth. */
export const NODE_HORIZONTAL_GAP = 32;
/** Vertical gap between disconnected play sections. */
export const PLAY_SECTION_GAP_Y = 80;

/** Default node bounds for React Flow / MiniMap before DOM measure. */
export const NODE_DIM = {
  fork: { width: 260, height: 168 },
  art: { width: 200, height: 72 },
  conditionalTask: { width: 260, height: 200 },
} as const;

/** Padding inside scope group frame nodes. */
export const GROUP_FRAME_PAD = 24;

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
