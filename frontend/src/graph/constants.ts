/** Vertical step between execution layers (playbook order, top → bottom). */
export const LAYER_GAP_Y = 120;
/** Horizontal step per scope_depth (nesting indent to the right). */
export const NEST_INDENT_X = 220;
/** Horizontal gap between sibling nodes at the same layer and scope_depth. */
export const NODE_HORIZONTAL_GAP = 12;
/** Vertical gap below preamble before play columns. */
export const PLAY_SECTION_GAP_Y = 80;
/** Horizontal gap between play columns (each play is its own vertical stack from the top). */
export const PLAY_COLUMN_GAP_X = 120;
/** Room at the bottom of a play frame for the “Next play” footer control. */
export const PLAY_FRAME_FOOTER_H = 48;

/** Default node bounds for React Flow / MiniMap before DOM measure. */
export const NODE_DIM = {
  fork: { width: 260, height: 168 },
  art: { width: 200, height: 72 },
  conditionalTask: { width: 260, height: 200 },
} as const;

/** Padding inside scope group frame nodes (left, top, bottom). */
export const GROUP_FRAME_PAD = 24;
/** Extra inset on the right between child content and the frame border. */
export const GROUP_FRAME_INSET_R = 8;
/** Extra bottom inset so the last child node does not clip the frame border. */
export const GROUP_FRAME_BOTTOM_EXTRA = 16;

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
