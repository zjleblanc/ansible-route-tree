# Frontend changelog

All notable UI changes for the Ansible Route Tree frontend are documented here. For architecture and contribution conventions, see [README.md](README.md).

**Entries**: Add a new dated section only when the user asks. Do not maintain an “Unreleased” section or pre-write future entries.

**Order**: Dated sections appear **newest first** (reverse chronological). When adding an entry, insert it **immediately below** the `---` after **Baseline** (or below the most recent dated section if Baseline is unchanged). Within the same date, place the new entry above other sections with that date unless the user specifies otherwise.

## Baseline

The frontend is a **Vite + React 18** single-page app that visualizes Ansible playbook route trees returned by the backend session API.

**Stack and shell**

- **PatternFly 6** for page layout, forms, alerts, and the node detail drawer.
- **React Flow** (`@xyflow/react`) for the interactive route graph (pan, zoom, minimap, controls).
- **Red Hat brand alignment**: graph node outlines and edge accents use tokens from `src/graph/nodeChrome.ts` and `PRIMARY_ACCENT` in `src/graph/constants.ts`, consistent with PatternFly overrides in `src/index.css`.

**User workflow**

1. Enter a Git repository URL (and optional ref / credentials) and **Analyze repository** → receive a session id and list of playbooks.
2. Select a playbook and **Load route graph** → fetch `RouteGraph` JSON and render nodes and edges.
3. Explore the graph: click nodes for JSON details; on fork nodes, choose **True** / **False** to highlight one branch and dim the other.
4. Optionally **Evaluate forks** with `env` and `extra_vars` JSON to populate simulation hints in the side panel.
5. Save and reload route trees in the browser (local persistence only; re-analyze to start a new server session).

**Code organization**

| Area | Location |
|------|----------|
| App shell (`ReactFlowProvider`) | `src/App.tsx` |
| State and API wiring | `src/InnerApp.tsx` |
| HTTP | `src/api/sessionApi.ts` |
| Graph types | `src/types/routeGraph.ts` |
| Layout, styling, React Flow mapping | `src/graph/` |
| Presentational UI | `src/components/` |

**Graph behavior (baseline)**

- Layout is computed in `layoutNodes.ts`: horizontal layers follow execution order from the playbook root; vertical bands separate preamble vs. each `Play` in YAML order.
- Nodes are custom React Flow types (`art`, `fork`) in `flowNodes.tsx`; edges are straight strokes using `PRIMARY_ACCENT`, with inactive fork branches grayed out when a branch is selected.
- The graph panel fills the main content area (`art-graph-host` in `index.css`) with a loading overlay while a graph request is in flight.

---

## 2026-06-04 — Compact graph layout and tighter sibling spacing

**Changes**

- **Compact layout** — Graph toolbar switch toggles a denser preset (smaller layer, play-column, nest-indent, and group-frame gaps). Choice is restored from `localStorage` (`ansible-route-tree.layout-density.v1`) on reload.
- **Layout spacing presets** — `layoutSpacing.ts` defines comfortable (existing `constants.ts` values) and compact spacing; `layoutNodes.ts` and `scopeGroups.ts` lay out from the active preset via `buildFlowElements`.
- **Sibling node gap** — Horizontal gap between tasks on the same layer and `scope_depth` is reduced (12px comfortable, 8px compact) without changing vertical layer spacing or play/group separation.

**Tuning layout density**

In `src/graph/layoutSpacing.ts`, adjust `COMPACT_SPACING` or `nodeHorizontalGap` in each preset. Layer and play gaps use `layerGapY`, `playSectionGapY`, and `playColumnGapX`; sibling tasks in a row use `nodeHorizontalGap` only.

**Related files**

| File | Role |
|------|------|
| `src/graph/layoutSpacing.ts` | Comfortable / compact spacing presets |
| `src/graph/layoutNodes.ts` | Positions from active spacing |
| `src/graph/scopeGroups.ts` | Frame padding from active spacing |
| `src/graph/flowElements.ts` | Wires density into layout |
| `src/graph/constants.ts` | Default comfortable `NODE_HORIZONTAL_GAP` |
| `src/lib/browserPersistence.ts` | Load / persist layout density |
| `src/components/RouteGraphPanel.tsx` | Compact layout switch |
| `src/InnerApp.tsx` | State and persistence wiring |

---

## 2026-05-25 — Play and include scope frames

**See also**: [Backend changelog — same feature](../backend/CHANGELOG.md#2026-05-25--play-and-include-scope-frames)

**Changes**

- **Scope group frames** — Play frames (purple) and include frames (red, lighter fill by nesting depth) wrap playbook scope; block/role frames keep the neutral dashed style. Chrome tokens live in `groupChrome.ts` and `index.css`.
- **Nested includes** — Include frames nest deepest-first; parent frames grow to fit child frames and tasks. Nested include entry nodes (conditional or plain) sit inside the parent include frame; the include anchor itself is never inside its own frame.
- **Conditional includes** — `collapseConditionalIncludes()` merges fork + include into one node (like conditional tasks). Skipped includes dim the whole include subtree (frames and tasks).
- **Play columns** — Each play lays out as its own vertical column from a shared top Y, side-by-side horizontally. **Next play ↓** on play frames pans to the next column (`focusPlayViewport.ts`).
- **Frame sizing** — Bounds are computed from relative child extents with extra bottom/right inset so the last task and nested frames stay inside the border.

**Related files**

| File | Role |
|------|------|
| `src/graph/scopeGroups.ts` | Frame build, nesting, expansion |
| `src/graph/groupChrome.ts` | Play/include frame class tokens |
| `src/graph/displayGraph.ts` | Conditional include merge |
| `src/graph/includeSkip.ts` | Skipped include inactive sets |
| `src/graph/layoutNodes.ts` | Play columns, `orderedPlayIds` |
| `src/graph/focusPlayViewport.ts` | Next-play viewport helper |
| `src/graph/flowElements.ts` | Play nav data, inactive styling |
| `src/graph/flowNodes.tsx` | Scope group variants, next-play footer |
| `src/graph/activePath.ts` | Conditional include branch traversal |
| `src/components/RouteGraphPanel.tsx` | Minimap colors for typed frames |
| `src/index.css` | Play/include/inactive frame styles |
| `src/types/routeGraph.ts` | `include_depth`, `parent_include_id` |

---

## 2026-05-16 — import_role and include_role expansion

**See also**: [Backend changelog — same feature](../backend/CHANGELOG.md#2026-05-16--import_role-and-include_role-expansion)

**Changes**

- **Role subtitles** — `Role` nodes show `data.tasks_file` in the graph subtitle when a role’s tasks file was resolved and expanded (same as `Include` nodes).

**Related files**

| File | Role |
|------|------|
| `src/graph/nodeMetadata.ts` | `tasks_file` subtitle for `Role` and `Include` |

---

## 2026-05-16 — Include expansion and fork path visualization

**See also**: [Backend changelog — same feature](../backend/CHANGELOG.md#2026-05-16--include-expansion-and-fork-path-visualization)

**Changes**

- **Synthetic merge nodes** — `collapseSyntheticNodes.ts` removes display-only join nodes after `when` forks and rewires edges; the API graph is unchanged for simulation.
- **Route view modes** — Simulation panel radios: **Show all paths** (every branch visible) and **Active path only** (nodes and edges on the selected route only). **Evaluate forks** applies simulation results to fork toggles and switches to active path mode.
- **Inactive branch styling** — In show-all mode, edges off the selected route use grey dashed strokes (`INACTIVE_EDGE_STROKE`, not animated), including the full downstream branch via `activeEdgeIds()`. Active path mode omits non-selected fork connectors entirely.
- **Include subtitles** — Include nodes show the expanded tasks file path from `data.tasks_file` in the node subtitle.

**Related files**

| File | Role |
|------|------|
| `src/graph/collapseSyntheticNodes.ts` | Hide synthetic merge nodes in the display graph |
| `src/graph/activePath.ts` | Active node/edge sets, path view mode types |
| `src/graph/flowElements.ts` | Path filtering, edge visibility and styling |
| `src/graph/constants.ts` | `INACTIVE_EDGE_STROKE`, `INACTIVE_EDGE_DASH` |
| `src/components/SimulationCard.tsx` | Route view radios |
| `src/InnerApp.tsx` | `pathViewMode`, simulate → branch choices |
| `src/lib/browserPersistence.ts` | Persist `pathViewMode` in saved snapshots |
| `src/graph/nodeMetadata.ts` | Include `tasks_file` subtitle |

---

## 2026-05-16 — Repository and saved-tree action controls

**Changes**

- **Connect to repository (`RepoFormCard.tsx`)** — Primary actions use shorter labels (**Analyze**, **Graph**) with PatternFly icons (`ProcessAutomationIcon`, `RouteIcon`). **Graph** and the playbook selector appear only after a successful analyze (`sessionId`). Buttons sit above the selector; analyze progress and the “N playbooks discovered” hint sit between the buttons and the select (hint text says “choose one below”). Graph/simulate loading messages stay in the graph and simulation panels, not this card.
- **Saved route trees (`SavedSessionsCard.tsx`)** — **Load**, **Delete**, and **Save** are icon-only toolbar buttons (`ImportIcon`, `TrashIcon`, `SaveIcon`) with `aria-label`s. Help copy refers to **Analyze** instead of “Analyze repository”.
- **Layout CSS (`index.css`)** — `art-repo-actions` stacks buttons, notes, and playbook select with tight vertical spacing; toolbar padding inside that block is removed to avoid a large gap above the hint.

**Related files**

| File | Role |
|------|------|
| `src/components/RepoFormCard.tsx` | Analyze/graph actions, conditional playbook select, inline notes |
| `src/components/SavedSessionsCard.tsx` | Icon-only load/delete/save controls |
| `src/InnerApp.tsx` | Passes `loadingPhase` into `RepoFormCard` |
| `src/index.css` | `art-repo-actions`, `art-repo-actions-notes`, `art-repo-hint` |

---

## 2026-05-16 — Graph view: cleaner edges and initial focus on playbook

**Changes**

- **Edge labels removed** — Connectors no longer display backend edge kinds or labels (e.g. `run`, `next`). `flowElements.ts` builds edges without a `label` property so the graph stays readable; edge styling (color, animation, fork branch dimming) is unchanged.
- **Initial viewport on load** — Replacing full-graph `fitView`, a new focus path runs when a `RouteGraph` is first loaded (fresh fetch or saved session):
  - The **playbook root** is resolved via `graphRootNodeId()` in `layoutNodes.ts` (kind `Playbook`, else first node with no incoming edges).
  - `GraphRootFocus` in `RouteGraphPanel.tsx` calls `setViewport` with values from `viewportFocusedOnRootNode()` in `focusRootViewport.ts`, placing the root node near the **top-left** of the pane at a fixed zoom.
  - Focus runs **once per loaded graph** (tracked by `RouteGraph` reference). Toggling fork branches does not reset pan/zoom.

**Tuning initial graph focus**

Edit `GRAPH_ROOT_FOCUS` in `src/graph/constants.ts`:

```ts
export const GRAPH_ROOT_FOCUS = {
  paddingLeft: 48,  // px from left edge of the React Flow pane to the root node
  paddingTop: 48,   // px from top edge
  zoom: 0.85,       // initial zoom (React Flow min/max still apply on the pane)
} as const;
```

- Increase `paddingLeft` / `paddingTop` to move the playbook node further from the corner.
- Raise `zoom` (up to `maxZoom` on `<ReactFlow>`, currently `1.5`) for a closer default view; lower it to see more of the tree without panning.
- Viewport math lives in `viewportFocusedOnRootNode()` if you need a different anchor (e.g. center of the node instead of its top-left position).

**Tuning layout (node spacing)**

Also in `src/graph/constants.ts`:

| Constant | Default | Effect |
|----------|---------|--------|
| `LAYER_GAP_X` | `320` | Horizontal distance between execution layers |
| `PLAY_ROW_GAP` | `300` | Vertical distance between play lanes |
| `WITHIN_PLAY_STACK_Y` | `80` | Vertical stack offset when multiple nodes share a layer |
| `NODE_DIM` | fork / art sizes | Default width/height before React Flow measures nodes |

**Related files**

| File | Role |
|------|------|
| `src/graph/flowElements.ts` | Builds nodes/edges (no edge labels) |
| `src/graph/focusRootViewport.ts` | Viewport calculation for root focus |
| `src/graph/layoutNodes.ts` | `graphRootNodeId()`, layout positions |
| `src/components/RouteGraphPanel.tsx` | `GraphRootFocus`, React Flow host |

---

## 2026-05-16 — Simulation card layout and matched graph height

**Changes**

- **Simulation card (`SimulationCard.tsx`, `index.css`)** — Collections list wraps and stays inside the card border; added spacing above **Evaluate forks**; removed the default blue focus ring on env / `extra_vars` textareas. The card uses natural content height (`height: auto`, `overflow: visible`) so long collection lists are not clipped.
- **Graph panel height** — The React Flow host no longer uses viewport-based `calc(100dvh …)` sizing. `InnerApp.tsx` wraps the graph and simulation columns in `art-graph-cell` / `art-simulation-cell`; CSS grid row height follows the simulation card, and `art-graph-host` plus `.react-flow` fill that height (`flex: 1`, `height: 100%`). A `240px` minimum applies when the card is very short (empty graph state).

**Related files**

| File | Role |
|------|------|
| `src/components/SimulationCard.tsx` | Simulation form, collections, evaluate forks |
| `src/InnerApp.tsx` | Grid column wrappers for graph and simulation |
| `src/index.css` | `art-main-grid`, `art-graph-cell`, `art-simulation-cell`, `art-simulation-card`, `art-graph-host` |

---

## 2026-05-16 — Configuration cards: titles and side-by-side layout

**Changes**

- **Connect to repository** — `RepoFormCard` uses a PatternFly `CardTitle` (“Connect to repository”), matching the “Saved route trees” heading on `SavedSessionsCard`.
- **Responsive config row** — `InnerApp.tsx` wraps both cards in `art-config-grid`. Below 992px they stack with a 16px gap; at `lg` and up they sit in two equal columns. When only one card is visible, it spans the full row.

**Related files**

| File | Role |
|------|------|
| `src/components/RepoFormCard.tsx` | Repository form card title |
| `src/components/SavedSessionsCard.tsx` | Saved trees card (spacing via grid gap) |
| `src/InnerApp.tsx` | `art-config-grid` wrapper |
| `src/index.css` | `art-config-grid` responsive grid |

---

## 2026-05-16 — Node metadata for plays and tasks

**See also**: [Backend changelog — same feature](../backend/CHANGELOG.md#2026-05-16--node-metadata-for-plays-and-tasks)

**Changes**

- **`GraphNode.metadata`** — Types and graph mapping consume the new optional field from `GET /sessions/:id/graph`. Play nodes expose `metadata.hosts`; task nodes expose `metadata.module` (resolved FQCN when the API provides it).
- **Graph subtitles** — `nodeMetadata.ts` formats metadata into a one-line subtitle (`hosts: …` for plays, module name for tasks). `flowElements.ts` passes `subtitle` into React Flow node data; `ArtDefault` in `flowNodes.tsx` renders it under the kind/label.
- **Detail drawer** — `NodeDetailDrawer.tsx` shows a dedicated metadata JSON block above the full `data` payload when metadata is non-empty.

Saved browser snapshots from before this API change will not include `metadata` until the graph is loaded again from the server.

**Related files**

| File | Role |
|------|------|
| `src/types/routeGraph.ts` | `metadata` on `GraphNode` |
| `src/graph/nodeMetadata.ts` | Subtitle formatting from metadata |
| `src/graph/flowElements.ts` | Passes `subtitle` and `metadata` into node data |
| `src/graph/flowNodes.tsx` | Subtitle under default node label |
| `src/components/NodeDetailDrawer.tsx` | Metadata section in drawer |
