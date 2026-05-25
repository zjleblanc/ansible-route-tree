# Ansible Route Tree — frontend

Vite + React + PatternFly UI that talks to the backend session API and renders the route graph with [React Flow](https://reactflow.dev/).

## Conventions (contributors and coding agents)

Cursor loads **[`.cursor/rules/frontend-architecture-and-brand.mdc`](../.cursor/rules/frontend-architecture-and-brand.mdc)** when you work under `frontend/`—that rule is the source of truth for:

- **Module boundaries**: `App.tsx` (shell only) → `InnerApp.tsx` (state + wiring) → `types/` → `api/` → `graph/` → `components/`.
- **Red Hat + PatternFly**: UI built with PatternFly components; graph and theme colors aligned with the [Red Hat brand color standards](https://www.redhat.com/en/about/brand/standards/color)—extend `src/graph/nodeChrome.ts` and keep `PRIMARY_ACCENT` / `index.css` brand tokens consistent rather than scattering new hex values.

Repo-level pointers: **[`AGENTS.md`](../AGENTS.md)**.

**Changelog**: [CHANGELOG.md](CHANGELOG.md) — baseline description of the UI and notes on graph/viewport behavior. Cross-stack features: document in both changelogs with links; see [AGENTS.md](../AGENTS.md#changelog).

## Run locally

From this folder (with the backend proxy or API available as configured in Vite):

```bash
npm install
npm run dev
```

## Source layout

| Path | Role |
|------|------|
| `src/App.tsx` | Root shell: wraps the app in `ReactFlowProvider` and loads React Flow base styles. |
| `src/InnerApp.tsx` | **Application controller**: session state, alerts, loading phases, branch choices for forks, and wiring between API + presentational components. |
| `src/main.tsx` | Vite entry: PatternFly base CSS, app CSS, mounts `App`. |
| `src/types/routeGraph.ts` | Shared TypeScript types for playbook list items, graph nodes/edges, `RouteGraph` JSON, fork simulation results, and fork branch handles. |
| `src/api/sessionApi.ts` | Thin `fetch` wrappers: `analyzeRepository`, `fetchRouteGraph`, `simulateRouteGraph`. Errors are thrown as `Error` with message text for toast handling in `InnerApp`. |
| `src/graph/constants.ts` | Layout spacing, node dimensions, primary accent color used by edges and defaults. |
| `src/graph/nodeChrome.ts` | Maps node `kind` to outline / minimap colors (brand-aligned palette). |
| `src/graph/layoutNodes.ts` | Pure layout: vertical execution layers + horizontal indent from `metadata.scope_depth`. |
| `src/graph/scopeGroups.ts` | Optional React Flow parent frames per `metadata.group_id`. |
| `src/graph/flowElements.ts` | Builds React Flow `Node` / `Edge` arrays from a `RouteGraph`, branch choices, and layout + chrome. |
| `src/graph/flowNodes.tsx` | Custom node components (`ForkNode`, `ArtDefault`) and `flowNodeTypes` map for `<ReactFlow nodeTypes={…} />`. |
| `src/components/Masthead.tsx` | Top bar branding. |
| `src/components/RepoFormCard.tsx` | Git credentials, analyze, playbook picker, load graph. |
| `src/components/RouteGraphPanel.tsx` | Graph host: empty state, `ReactFlow`, minimap/controls/background, graph loading overlay. |
| `src/components/SimulationCard.tsx` | Env / extra JSON inputs, evaluate forks, warnings and collections from the loaded graph. |
| `src/components/NodeDetailDrawer.tsx` | Right drawer for selected node JSON. |
| `src/index.css` | App-specific layout and PatternFly tweaks. |

## Data flow

1. User submits repo details → `InnerApp` calls `analyzeRepository` → `sessionId` + `playbooks` update; graph is cleared.
2. User picks a playbook and loads graph → `fetchRouteGraph` → `graph` state updates.
3. `useMemo` in `InnerApp` calls `buildFlowElements(graph, branchChoices, setBranchChoice)` whenever the graph or branch toggles change → `RouteGraphPanel` receives `nodes` / `edges`.
4. Fork nodes call `setBranchChoice` from node data → edges dim the non-chosen branch.
5. Simulation → `simulateRouteGraph` → `forkHints` shown in `SimulationCard`.
6. Node click → `InnerApp` sets `selected` + opens `NodeDetailDrawer`.

## Backend endpoints (expected)

- `POST /sessions/analyze` — body: git URL, ref, optional auth; returns `session_id` and `playbooks`.
- `GET /sessions/:id/graph?playbook=…` — returns `RouteGraph` JSON.
- `POST /sessions/:id/simulate` — body: `playbook`, `env`, `extra_vars`; returns `{ forks: ForkEval[] }`.

## Extending the UI

- **New node kinds or styling**: extend `nodeChromeForKind` and, if needed, `flowNodes.tsx` / dimensions in `constants.ts`.
- **Layout changes**: edit `layoutNodes.ts` and `constants.ts`; scope frames in `scopeGroups.ts`; keep `flowElements.ts` as the bridge to React Flow.
- **New API calls**: add functions in `sessionApi.ts` and invoke them from `InnerApp` (or a dedicated hook if the app grows further).
