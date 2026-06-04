import {
  GROUP_FRAME_BOTTOM_EXTRA,
  GROUP_FRAME_INSET_R,
  GROUP_FRAME_PAD,
  LAYER_GAP_Y,
  NEST_INDENT_X,
  NODE_HORIZONTAL_GAP,
  PLAY_COLUMN_GAP_X,
  PLAY_FRAME_FOOTER_H,
  PLAY_SECTION_GAP_Y,
} from "./constants";

export type GraphLayoutDensity = "comfortable" | "compact";

export type GraphLayoutSpacing = {
  layerGapY: number;
  nestIndentX: number;
  nodeHorizontalGap: number;
  playSectionGapY: number;
  playColumnGapX: number;
  playFrameFooterH: number;
  groupFramePad: number;
  groupFrameInsetR: number;
  groupFrameBottomExtra: number;
};

const COMFORTABLE_SPACING: GraphLayoutSpacing = {
  layerGapY: LAYER_GAP_Y,
  nestIndentX: NEST_INDENT_X,
  nodeHorizontalGap: NODE_HORIZONTAL_GAP,
  playSectionGapY: PLAY_SECTION_GAP_Y,
  playColumnGapX: PLAY_COLUMN_GAP_X,
  playFrameFooterH: PLAY_FRAME_FOOTER_H,
  groupFramePad: GROUP_FRAME_PAD,
  groupFrameInsetR: GROUP_FRAME_INSET_R,
  groupFrameBottomExtra: GROUP_FRAME_BOTTOM_EXTRA,
};

const COMPACT_SPACING: GraphLayoutSpacing = {
  layerGapY: 72,
  nestIndentX: 160,
  nodeHorizontalGap: 8,
  playSectionGapY: 48,
  playColumnGapX: 72,
  playFrameFooterH: 40,
  groupFramePad: 16,
  groupFrameInsetR: 6,
  groupFrameBottomExtra: 12,
};

export function layoutSpacingForDensity(density: GraphLayoutDensity): GraphLayoutSpacing {
  return density === "compact" ? COMPACT_SPACING : COMFORTABLE_SPACING;
}
